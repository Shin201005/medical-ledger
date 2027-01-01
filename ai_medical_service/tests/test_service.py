import os,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import cv2,numpy as np,pytest
from fastapi.testclient import TestClient
from main import app
from imaging import card_pipeline,xray_pipeline,decode
from csv_service import clean_csv
os.environ['AI_SERVICE_TOKEN']='test-service-token'
client=TestClient(app)
headers={'x-service-token':'test-service-token'}
def test_image_pipeline():
    image=np.random.default_rng(42).integers(0,255,(128,128,3),dtype=np.uint8)
    assert set(np.unique(card_pipeline(image))).issubset({0,255})
    assert xray_pipeline(image).shape==(128,128)
    with pytest.raises(ValueError):decode(b'bad')
def test_csv():
    head='owner_id,title,icd10,file_name,insurance_id\n'
    row='12345678-1234-1234-1234-123456789012,Test,j00,a.pdf,0000000001\n'
    result=clean_csv((head+row+row+'12345678-1234-1234-1234-123456789012,,J00,b.pdf,0000000001\n'+'12345678-1234-1234-1234-123456789012,Test,J00,../bad.pdf,0000000001\n').encode())
    assert len(result['accepted'])==1
    assert result['accepted'][0]['icd10']=='J00'
    assert result['accepted'][0]['insurance_id']=='0000000001'
    assert [r['reason'] for r in result['rejected']]==['DUPLICATE','MISSING_DATA','INVALID_FILE_NAME']
    with pytest.raises(ValueError):clean_csv(b'bad,columns\na,b')
def test_api_auth_and_images():
    assert client.post('/api/lab/clean',files={'file':('a.csv',b'abc')}).status_code==401
    assert client.post('/api/lab/clean',headers=headers,files={'file':('a.csv',b'abc')}).status_code==422
    assert client.post('/api/medical-image/enhance-xray',headers=headers,files={'file':('a.png',b'abc')}).status_code==422
    _,encoded=cv2.imencode('.png',np.zeros((64,64,3),np.uint8))
    r=client.post('/api/medical-image/enhance-xray',headers=headers,files={'file':('x.png',encoded.tobytes())})
    assert r.status_code==200 and r.headers['content-type']=='image/png'
    assert client.get('/health').json()['status']=='UP'

def test_product_ocr_auth_validation_and_image_cleanup(monkeypatch):
    import product_ocr
    seen = []
    def recognize(image):
        seen.append(image)
        return {'text': 'Gac y te', 'suggestedName': 'Gac y te'}
    monkeypatch.setattr(product_ocr, 'recognize', recognize)
    assert client.post('/api/products/ocr', files={'file': ('x.png', b'x')}).status_code == 401
    assert client.post('/api/products/ocr', headers=headers, files={'file': ('x.png', b'x')}).status_code == 422
    _, encoded = cv2.imencode('.png', np.full((64,64,3), 200, np.uint8))
    result = client.post('/api/products/ocr', headers=headers, files={'file': ('label.png', encoded.tobytes())})
    assert result.status_code == 200
    assert result.json()['suggestedName'] == 'Gac y te'
    assert seen and np.count_nonzero(seen[0]) == 0

def test_ekyc_verify_groups_boxes_without_hiding_weak_digits(monkeypatch):
    from types import SimpleNamespace
    import identity
    cells = [([[i*60,0],[i*60+45,0],[i*60+45,20],[i*60,20]],text,.99)
             for i,text in enumerate(['DN','4','01','012','345','6789'])]
    monkeypatch.setattr(identity, 'reader', lambda: SimpleNamespace(readtext=lambda *args, **kwargs: list(reversed(cells))))
    monkeypatch.setitem(sys.modules, 'face_recognition', SimpleNamespace(
        face_encodings=lambda image: [np.zeros(128)],
        face_distance=lambda *args: [0.2252]))
    image=np.full((128,128,3),200,np.uint8)
    result=identity.verify(image,image)
    assert result['identity_code']=='DN4010123456789'
    assert result['face_match'] is True
    box,text,_=cells[1]
    cells[1]=(box,text,.65)
    result=identity.verify(image,image)
    assert result['identity_code'] is None
    assert result['face_distance']==0.2252

def test_identity_tries_original_before_threshold_and_merges_missing_fields(monkeypatch):
    from types import SimpleNamespace
    import identity
    original=[([[0,0],[60,0],[60,20],[0,20]],'DN4010123456789',.99)]
    fallback=[([[0,40],[250,40],[250,60],[0,60]],'Họ và tên: Nguyễn Minh Khoa',.99),
              ([[0,80],[250,80],[250,100],[0,100]],'Ngày sinh: 15/08/2002',.99)]
    images=[]
    def read(image,**kwargs):
        images.append(image)
        return original if len(images)==1 else fallback
    monkeypatch.setattr(identity,'reader',lambda:SimpleNamespace(readtext=read))
    image=np.full((128,128,3),200,np.uint8)
    result=identity.extract_identity(image)
    assert images[0] is image and len(images)==2
    assert result=={'identity_code':'DN4010123456789','full_name':'Nguyễn Minh Khoa','birth_date':'2002-08-15'}
    assert np.count_nonzero(images[1])==0

def test_ekyc_verify_allows_card_without_selfie(monkeypatch):
    import identity
    monkeypatch.setattr(identity, 'extract_identity', lambda card: {
        'identity_code': 'DN4010123456789',
        'full_name': 'Nguyễn Minh Khoa',
        'birth_date': '2002-08-15',
    })
    _, encoded = cv2.imencode('.png', np.full((64, 64, 3), 200, np.uint8))
    response = client.post(
        '/api/medical-ekyc/verify',
        headers=headers,
        files={'card': ('card.png', encoded.tobytes(), 'image/png')},
    )
    assert response.status_code == 200
    assert response.json() == {
        'identity_code': 'DN4010123456789',
        'full_name': 'Nguyễn Minh Khoa',
        'birth_date': '2002-08-15',
        'face_match': None,
        'face_distance': None,
        'reason': 'SELFIE_NOT_PROVIDED',
        'status': 'MANUAL_REVIEW_NEEDED',
    }


def test_identity_upscales_small_card_when_single_digit_box_missed(monkeypatch):
    from types import SimpleNamespace
    import identity
    seen_shapes = []
    small_pass = [
        ([[0, 40], [250, 40], [250, 60], [0, 60]], 'Họ và tên: Trần Thị Demo', .99),
        ([[0, 80], [250, 80], [250, 100], [0, 100]], 'Ngày sinh: 20/05/2001', .99),
    ]
    upscaled_pass = [
        ([[i * 60, 0], [i * 60 + 45, 0], [i * 60 + 45, 25], [i * 60, 25]], t, .99)
        for i, t in enumerate(['Mã số:', 'DN', '4', '01', '01', '23456790'])
    ]
    def read(image, **kwargs):
        seen_shapes.append(image.shape[:2])
        return upscaled_pass if max(image.shape[:2]) > 400 else small_pass
    monkeypatch.setattr(identity, 'reader', lambda: SimpleNamespace(readtext=read))
    image = np.full((240, 360, 3), 200, np.uint8)
    result = identity.extract_identity(image)
    assert result == {
        'identity_code': 'DN4010123456790',
        'full_name': 'Trần Thị Demo',
        'birth_date': '2001-05-20',
    }
    assert any(max(s) > 400 for s in seen_shapes)
