"""Tìm kiếm bao bì bằng OpenCV cổ điển. Không cần thêm model học sâu hay OCR."""
import base64
import cv2
import numpy as np
from image_steps import fit, Steps

def describe_package(image):
    source=fit(image,maximum=640)
    gray=hsv=thumb=None
    try:
        steps=Steps()
        steps.add('Ảnh bao bì',source,'Chụp gần, bao bì chiếm phần lớn ảnh; nền và góc chụp ảnh hưởng kết quả.','source = fit(image, maximum=640)',parents=[])
        gray=cv2.cvtColor(source,cv2.COLOR_BGR2GRAY)
        steps.add('Ảnh xám cho đặc trưng ORB',gray,'Tìm các điểm góc/họa tiết để đối chiếu ảnh có thay đổi góc và kích thước vừa phải.','gray = cv2.cvtColor(source, cv2.COLOR_BGR2GRAY)')
        orb=cv2.ORB_create(nfeatures=100,edgeThreshold=15,fastThreshold=12)
        keypoints,descriptors=orb.detectAndCompute(gray,None)
        if descriptors is not None and len(keypoints)>100:
            indices=sorted(range(len(keypoints)),key=lambda i:keypoints[i].response,reverse=True)[:100]
            keypoints=[keypoints[i] for i in indices];descriptors=descriptors[indices]
        marked=cv2.drawKeypoints(source,keypoints,None,color=(20,190,40))
        steps.add('Điểm đặc trưng ORB',marked,'Điểm xanh là vùng có họa tiết để so sánh; bao bì trơn có thể không có đủ điểm.','orb = cv2.ORB_create(nfeatures=100); orb.detectAndCompute(gray,None)',parents=[1,2])
        marked.fill(0)
        hsv=cv2.cvtColor(source,cv2.COLOR_BGR2HSV)
        histogram=cv2.calcHist([hsv],[0,1,2],None,[12,4,2],[0,180,0,256,0,256]).flatten()
        histogram/=max(float(histogram.sum()),1)
        thumb=cv2.resize(gray,(9,8),interpolation=cv2.INTER_AREA)
        dhash=''.join('1' if x else '0' for x in (thumb[:,1:]>thumb[:,:-1]).flatten())
        canvas=np.full((180,480,3),245,np.uint8)
        for i,value in enumerate(histogram):cv2.rectangle(canvas,(i*5,179),(i*5+3,179-round(float(value)*170/max(float(histogram.max()),.001))),(40,135,110),-1)
        steps.add('Histogram màu HSV',canvas,'96 ô đếm tỷ lệ màu. Kết hợp màu với họa tiết ORB và bố cục; cùng màu không có nghĩa cùng thuốc.','cv2.calcHist([hsv],[0,1,2],None,[12,4,2],[0,180,0,256,0,256])',parents=[1]);canvas.fill(0)
        preview=fit(image,maximum=384)
        success,encoded=cv2.imencode('.jpg',preview,[cv2.IMWRITE_JPEG_QUALITY,75]);preview.fill(0)
        if not success:raise ValueError('INVALID_IMAGE')
        return {'descriptor':{'version':1,'histogram':[round(float(v),7) for v in histogram],'dhash':dhash,'orb':[] if descriptors is None else [row.tobytes().hex() for row in descriptors]},'preview':'data:image/jpeg;base64,'+base64.b64encode(encoded).decode('ascii'),'steps':steps.items}
    finally:
        for array in (source,gray,hsv,thumb):
            if array is not None:array.fill(0)
