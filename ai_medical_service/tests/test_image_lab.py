import base64
import sys
from pathlib import Path
from types import SimpleNamespace
import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from image_lab import catalog, process_image
from main import app


def label_image():
    image=np.full((180,360,3),245,np.uint8)
    image[:,:,0]=np.tile(np.linspace(140,245,360).astype(np.uint8),(180,1))
    cv2.putText(image,'PARACETAMOL 500 mg',(12,55),cv2.FONT_HERSHEY_SIMPLEX,.7,(20,20,20),2)
    cv2.putText(image,'DEMO LABEL',(12,110),cv2.FONT_HERSHEY_SIMPLEX,.7,(50,80,120),2)
    return image

def pixels(step):
    assert step['image'].startswith('data:image/png;base64,')
    raw=base64.b64decode(step['image'].split(',',1)[1],validate=True)
    image=cv2.imdecode(np.frombuffer(raw,np.uint8),cv2.IMREAD_UNCHANGED)
    assert image is not None
    assert image.shape[:2]==(step['height'],step['width'])
    return image

def portrait():
    return cv2.imread(str(Path(__file__).resolve().parents[2]/'docs/image-lab/samples/chan-dung-gia-lap.png'))

def test_real_haar_finds_face_in_synthetic_portrait():
    result=process_image(portrait(),'face')
    assert result['summary']['faceDetected'] is True
    assert pixels(result['steps'][12]).shape==(160,160,3)

def test_face_comparison_shows_features_and_distance_but_has_no_identity_write(monkeypatch):
    calls=[]
    def encodings(image,**kwargs):
        calls.append(kwargs)
        return [np.full(128,.01*len(calls),np.float64)]
    monkeypatch.setitem(sys.modules,'face_recognition',SimpleNamespace(
        face_landmarks=lambda image,locs,**kwargs:[{'nose_tip':[(locs[0][3]+20,locs[0][0]+20)]}],
        face_encodings=encodings))
    result=process_image(portrait(),'face',portrait())
    assert result['summary']['comparisonPerformed'] is True
    assert result['summary']['distance']==round(np.sqrt(128)*.01,4)
    assert len(result['steps'])==17
    assert result['summary']['similar'] is True
    assert result['steps'][15]['metrics']['distance']==result['summary']['distance']
    assert all('known_face_locations' in call for call in calls)
    assert 'không cập nhật trạng thái eKYC' in result['notice']


def test_catalog_contains_only_mechanism_15_and_removed_mechanisms_rejected():
    assert [(item['id'], item['number']) for item in catalog()] == [('face', 15)]
    for old in ['grayscale', 'brightness', 'contrast', 'negative', 'histogram', 'clahe', 'gaussian', 'median', 'bilateral', 'sharpen', 'restore', 'threshold', 'morphology', 'edges']:
        with pytest.raises(ValueError, match='IMAGE_LAB_MECHANISM_INVALID'):
            process_image(label_image(), old)


def test_face_steps_are_images_and_do_not_modify_input():
    image = portrait()
    before = image.copy()
    result = process_image(image, 'face')
    assert np.array_equal(image, before)
    assert len(result['steps']) == 17
    for number, step in enumerate(result['steps'], 1):
        assert step['number'] == number
        assert all(0 < parent < number for parent in step['fromSteps'])
        assert step['operation'] and '\n' not in step['operation']
        if step['kind'] == 'image':
            assert max(pixels(step).shape[:2]) <= 640
        else:
            assert step['image'] is None and step['images'] == []


def test_no_face_and_multiple_faces_do_not_compare(monkeypatch):
    import face_processing
    result = process_image(np.zeros((80, 80, 3), np.uint8), 'face')
    assert result['summary']['faceDetected'] is False
    assert len(result['steps']) == 17
    class Multiple:
        def empty(self): return False
        def detectMultiScale(self, *args, **kwargs): return np.array([[1, 1, 30, 30], [40, 1, 30, 30]])
    monkeypatch.setattr(face_processing.cv2, 'CascadeClassifier', lambda *args: Multiple())
    result = process_image(np.zeros((80, 80, 3), np.uint8), 'face')
    assert result['summary']['faceDetected'] is False
    assert result['steps'][9]['details']['Ảnh chính']['Số mặt'] == 2


def test_size_limits_and_encoding_validation(monkeypatch):
    from face_processing import encode_face, compare_vectors
    with pytest.raises(ValueError): process_image(np.zeros((8, 8, 3), np.uint8), 'face')
    result = process_image(np.zeros((900, 1200, 3), np.uint8), 'face')
    assert result['input']['width'] == 640
    fake = SimpleNamespace(face_landmarks=lambda *a, **k: [], face_encodings=lambda *a, **k: [np.zeros(127)])
    with pytest.raises(RuntimeError): encode_face(fake, np.zeros((80,80,3),np.uint8), (1,30,30,1))
    with pytest.raises(RuntimeError): compare_vectors(np.full(128,np.nan), np.zeros(128))


def test_api_auth_and_face_only_catalog(monkeypatch):
    monkeypatch.setenv('AI_SERVICE_TOKEN', 'face-test')
    client = TestClient(app)
    headers = {'x-service-token': 'face-test'}
    assert client.get('/api/image-lab/mechanisms').status_code == 401
    assert client.get('/api/image-lab/mechanisms', headers=headers).json()[0]['number'] == 15
    _, buffer = cv2.imencode('.png', portrait())
    files = {'file': ('portrait.png', buffer.tobytes(), 'image/png')}
    assert client.post('/api/image-lab/process', data={'mechanism':'face'}, files=files).status_code == 401
    response = client.post('/api/image-lab/process', headers=headers, data={'mechanism':'face'}, files=files)
    assert response.status_code == 200
    assert len(response.json()['steps']) == 17
    assert client.post('/api/image-lab/process', headers=headers, data={'mechanism':'median'}, files=files).status_code == 422
    assert client.post('/api/image-lab/process', headers=headers, data={'mechanism':'face'}, files={'file':('bad.png',b'bad','image/png')}).status_code == 422


def test_seventeen_unique_actions_with_model_coordinates_and_skipped_comparison():
    result = process_image(portrait(), 'face')
    steps = result['steps']
    assert [s['number'] for s in steps] == list(range(1, 18))
    assert len({s['title'] for s in steps}) == 17
    for number in [8, 9, 10, 12, 16]:
        assert steps[number-1]['kind'] == 'information'
        assert steps[number-1]['images'] == []
    assert steps[8]['details']['Trạng thái nạp'] == 'Thành công'
    assert steps[11]['details']['Ảnh chính']['w'] > 0
    assert all(s['status'] == 'skipped' for s in steps[13:])
    assert not any('distance' in s['metrics'] for s in steps)


def test_two_inputs_group_into_same_seventeen_actions_and_distance_separate(monkeypatch):
    monkeypatch.setitem(sys.modules, 'face_recognition', SimpleNamespace(
        face_landmarks=lambda *a, **k: [],
        face_encodings=lambda *a, **k: [np.zeros(128, np.float64)]))
    result = process_image(portrait(), 'face', portrait())
    steps = result['steps']
    assert len(steps) == 17
    assert all(s['status'] == 'completed' for s in steps)
    for number in [1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 15]:
        assert len(steps[number-1]['images']) == 2
    assert steps[15]['kind'] == 'information'
    assert steps[15]['metrics'] == {'distance': 0.0}
    assert steps[16]['metrics'] == {'similar': True}
    assert 'distance' not in steps[16]['metrics']
    assert steps[15]['operation'].startswith('distance =')
    assert steps[16]['operation'] == 'similar = distance < 0.45'


@pytest.mark.parametrize('brightness,gamma', [(40, .8), (130, 1.0), (220, 1.2)])
def test_preprocessing_branches_and_gamma_are_correct(brightness, gamma, monkeypatch):
    import face_processing
    seen = []
    class Detector:
        def empty(self): return False
        def detectMultiScale(self, image, **kwargs):
            seen.append(image.copy())
            return []
    monkeypatch.setattr(face_processing.cv2, 'CascadeClassifier', lambda *args: Detector())
    rng = np.random.default_rng(42)
    image = np.clip(brightness + rng.integers(-15, 16, (80, 80, 3)), 0, 255).astype(np.uint8)
    before = image.copy()
    result = face_processing.detect_face(image)
    assert result['gamma'] == gamma
    expected = np.clip(255 * (result['gray'].astype(np.float32) / 255) ** gamma, 0, 255).astype(np.uint8)
    assert np.array_equal(result['corrected'], expected)
    assert np.array_equal(result['smooth'], cv2.bilateralFilter(expected, 5, 25, 25))
    assert result['histogram'].sum() == 80 * 80
    assert np.array_equal(result['equal'], cv2.equalizeHist(result['smooth']))
    assert np.array_equal(result['clahe'], cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(result['smooth']))
    sharp = cv2.addWeighted(result['clahe'], 1.3, cv2.GaussianBlur(result['clahe'], (0, 0), 1.0), -0.3, 0)
    assert np.array_equal(seen[0], sharp)
    assert np.array_equal(image, before)
    if gamma < 1: assert result['corrected'].mean() > result['gray'].mean()
    if gamma > 1: assert result['corrected'].mean() < result['gray'].mean()


def test_histogram_and_contrast_cards_branch_from_same_smoothed_image():
    steps = process_image(portrait(), 'face')['steps']
    assert all(steps[index]['fromSteps'] == [3] for index in [3, 4, 5])
    assert steps[6]['fromSteps'] == [6]
    assert steps[9]['fromSteps'] == [7, 9]
    assert pixels(steps[3]).shape == (240, 560, 3)
