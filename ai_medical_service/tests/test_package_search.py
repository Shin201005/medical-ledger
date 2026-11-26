import sys,base64
from pathlib import Path
import cv2,numpy as np
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from package_search import describe_package
from main import app

def sample():
 image=np.full((180,300,3),(70,50,200),np.uint8)
 cv2.putText(image,'DEMO PACKAGE',(15,80),cv2.FONT_HERSHEY_SIMPLEX,.7,(250,250,250),2)
 return image

def test_features_bounded_deterministic_and_input_unchanged():
 image=sample();before=image.copy();a=describe_package(image);b=describe_package(image)
 assert np.array_equal(image,before) and a['descriptor']==b['descriptor']
 d=a['descriptor'];assert len(d['histogram'])==96 and abs(sum(d['histogram'])-1)<.01
 assert len(d['dhash'])==64 and len(d['orb'])<=100
 assert len(a['steps'])==4 and a['preview'].startswith('data:image/jpeg;base64,')
 assert all(len(row)==64 for row in d['orb'])
 for step in a['steps']:
  pixels=cv2.imdecode(np.frombuffer(base64.b64decode(step['image'].split(',')[1]),np.uint8),cv2.IMREAD_COLOR)
  assert pixels is not None and max(pixels.shape[:2])<=640

def test_solid_package_handles_no_keypoints():
 result=describe_package(np.full((40,60,3),100,np.uint8))
 assert result['descriptor']['orb']==[]

def test_actual_http_pipeline_auth_and_bad_image(monkeypatch):
 monkeypatch.setenv('AI_SERVICE_TOKEN','package-test')
 image=cv2.imencode('.png',sample())[1].tobytes()
 with TestClient(app) as client:
  assert client.post('/api/products/package-descriptor',files={'file':('a.png',image,'image/png')}).status_code==401
  response=client.post('/api/products/package-descriptor',headers={'x-service-token':'package-test'},files={'file':('a.png',image,'image/png')})
  assert response.status_code==200 and len(response.json()['steps'])==4
  assert client.post('/api/products/package-descriptor',headers={'x-service-token':'package-test'},files={'file':('a.png',b'invalid','image/png')}).status_code==422

def test_narrow_image_is_encoded_without_second_resize_validation_error():
 result=describe_package(np.full((40,1200,3),100,np.uint8))
 assert result['preview'].startswith('data:image/jpeg;base64,')
