import sys,base64
from pathlib import Path
import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from product_search import analyze_label
from main import app
class Engine:
 def __init__(self, texts): self.texts=iter(texts);self.calls=0
 def readtext(self,image,detail):
  self.calls+=1
  return [(None,text,.99) for text in next(self.texts)]
def sample():
 image=np.full((180,360,3),230,np.uint8)
 cv2.putText(image,'PARACETAMOL 500mg',(8,80),cv2.FONT_HERSHEY_SIMPLEX,.7,(20,20,20),2)
 return image
def pixels(step):return cv2.imdecode(np.frombuffer(base64.b64decode(step['image'].split(',')[1]),np.uint8),cv2.IMREAD_UNCHANGED)
def test_seven_real_images_first_four_are_sequential_and_input_is_preserved():
 image=sample();before=image.copy();engine=Engine([['PARACETAMOL 500mg'],[],['PARACETAMOL 500mg']]);result=analyze_label(image,engine)
 assert np.array_equal(before,image)
 assert len(result['steps'])==7 and engine.calls==3
 gray=cv2.cvtColor(image,cv2.COLOR_BGR2GRAY);smooth=cv2.GaussianBlur(gray,(3,3),.5);clahe=cv2.createCLAHE(clipLimit=2,tileGridSize=(8,8)).apply(smooth)
 for number,expected in [(1,image),(2,gray),(3,smooth),(4,clahe)]:assert np.array_equal(pixels(result['steps'][number-1]),expected)
 assert result['steps'][5]['fromSteps']==[4,5]
 assert result['variants'][0]['text']=='PARACETAMOL 500mg'
def test_binary_fallback_only_when_three_variants_empty():
 engine=Engine([[],[],[],['TH001']]);result=analyze_label(sample(),engine)
 assert engine.calls==4 and result['variants'][-1]['step']==7
 assert result['variants'][-1]['text']=='TH001'
def test_service_auth_and_actual_pipeline(monkeypatch):
 import product_search
 real=analyze_label
 monkeypatch.setenv('AI_SERVICE_TOKEN','test-label-token')
 monkeypatch.setattr(product_search,'analyze_label',lambda image:real(image,Engine([['Paracetamol 500mg'],[],[]])))
 encoded=cv2.imencode('.png',sample())[1].tobytes()
 with TestClient(app) as client:
  assert client.post('/api/products/search-label',files={'file':('x.png',encoded,'image/png')}).status_code==401
  response=client.post('/api/products/search-label',headers={'x-service-token':'test-label-token'},files={'file':('x.png',encoded,'image/png')})
  assert response.status_code==200 and len(response.json()['steps'])==7
  assert client.post('/api/products/search-label',headers={'x-service-token':'test-label-token'},files={'file':('x.png',b'invalid','image/png')}).status_code==422
