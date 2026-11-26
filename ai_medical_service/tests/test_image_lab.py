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


@pytest.mark.parametrize('item',catalog(),ids=lambda item:item['id'])
def test_all_fifteen_generate_ordered_real_images(item):
    image=label_image();before=image.copy();result=process_image(image,item['id'])
    assert np.array_equal(image,before)  # Caller input is not mutated.
    assert len(result['steps'])>=3
    for number,step in enumerate(result['steps'],1):
        assert step['number']==number
        assert all(0<parent<number for parent in step['fromSteps'])
        assert step['explanation'] and step['operation']
        decoded=pixels(step)
        assert max(decoded.shape[:2])<=640


def test_negative_is_inverse_and_brightness_clips_instead_of_wrapping():
    image=np.full((40,40,3),240,np.uint8)
    bright=process_image(image,'brightness')
    assert np.all(pixels(bright['steps'][-1])==255)
    inverse=process_image(image,'negative')
    assert np.all(pixels(inverse['steps'][1]).astype(int)+pixels(inverse['steps'][-1]).astype(int)==255)


def test_constant_image_has_no_sobel_or_canny_edges():
    result=process_image(np.full((60,80,3),128,np.uint8),'edges')
    for step in result['steps'][3:]:assert np.count_nonzero(pixels(step))==0


def test_restoration_has_known_reference_and_improves_simulated_psnr():
    result=process_image(label_image(),'restore')
    noisy,restored=result['steps'][2:4]
    assert restored['metrics']['PSNR dB']>noisy['metrics']['PSNR dB']
    assert noisy['parameters']['seed']==42


def test_morphology_open_and_close_use_separate_intermediate_branches():
    result=process_image(label_image(),'morphology');steps=result['steps']
    assert steps[6]['fromSteps']==[5]
    assert steps[7]['fromSteps']==[6]
    opened=pixels(steps[6]);closed=pixels(steps[7]);foreground=pixels(steps[3])
    assert np.count_nonzero(opened)<=np.count_nonzero(foreground)
    assert np.count_nonzero(closed)>=np.count_nonzero(foreground)


def test_large_input_is_bounded_and_invalid_reference_rejected():
    result=process_image(np.zeros((900,1200,3),np.uint8),'grayscale')
    assert result['input']['resized'] is True
    assert result['input']['width']==640
    with pytest.raises(ValueError):process_image(label_image(),'no-such-mechanism')
    with pytest.raises(ValueError):process_image(label_image(),'median',label_image())
    with pytest.raises(ValueError):process_image(np.zeros((8,8,3),np.uint8),'median')


def portrait():
    return cv2.imread(str(Path(__file__).resolve().parents[2]/'docs/image-lab/samples/chan-dung-gia-lap.png'))


def test_real_haar_finds_face_in_synthetic_portrait():
    result=process_image(portrait(),'face')
    assert result['summary']['faceDetected'] is True
    assert pixels(result['steps'][-1]).shape==(160,160,3)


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
    assert len(result['steps'])==14
    assert result['summary']['similar'] is True
    assert result['steps'][-1]['metrics']['distance']==result['summary']['distance']
    assert all('known_face_locations' in call for call in calls)
    assert 'không cập nhật trạng thái eKYC' in result['notice']


def test_api_requires_service_token_and_returns_every_step(monkeypatch):
    monkeypatch.setenv('AI_SERVICE_TOKEN','lab-test')
    client=TestClient(app);ok,buffer=cv2.imencode('.png',label_image());assert ok
    files={'file':('label.png',buffer.tobytes(),'image/png')}
    assert client.get('/api/image-lab/mechanisms').status_code==401
    assert client.post('/api/image-lab/process',data={'mechanism':'median'},files=files).status_code==401
    headers={'x-service-token':'lab-test'}
    assert len(client.get('/api/image-lab/mechanisms',headers=headers).json())==15
    response=client.post('/api/image-lab/process',headers=headers,data={'mechanism':'median'},files=files)
    assert response.status_code==200
    assert len(response.json()['steps'])==4
    assert client.post('/api/image-lab/process',headers=headers,data={'mechanism':'bad'},files=files).status_code==422
    assert client.post('/api/image-lab/process',headers=headers,data={'mechanism':'median'},files={'file':('bad.png',b'bad')}).status_code==422


def test_edge_thinning_and_hysteresis_keep_connected_weak_pixels_only():
    from image_lab import suppress_nonmax,link_edges
    magnitude=np.zeros((9,9),np.float32);magnitude[1:8,3]=50;magnitude[1:8,4]=100;magnitude[1:8,5]=30
    thin=suppress_nonmax(magnitude,np.ones((9,9),np.float32),np.zeros((9,9),np.float32))
    assert np.all(thin[1:8,3]==0) and np.all(thin[1:8,4]==100)
    source=np.zeros((9,9),np.float32);source[1,1]=200;source[1,2:5]=80;source[6,6]=80
    classified,linked=link_edges(source,50,150)
    assert classified[1,1]==255 and classified[1,2]==128
    assert np.all(linked[1,1:5]==255) and linked[6,6]==0


def test_every_mechanism_can_be_serialized_through_fastapi(monkeypatch):
    monkeypatch.setenv('AI_SERVICE_TOKEN','lab-test')
    client=TestClient(app);_,buffer=cv2.imencode('.png',label_image())
    for mechanism in catalog():
        response=client.post('/api/image-lab/process',headers={'x-service-token':'lab-test'},
                             data={'mechanism':mechanism['id']},files={'file':('label.png',buffer.tobytes(),'image/png')})
        assert response.status_code==200,(mechanism['id'],response.text)
        assert response.json()['mechanism']['id']==mechanism['id']
        assert len(response.json()['steps'])>=3
