"""Các helper ảnh dùng chung cho khuôn mặt, OCR nhãn và tìm bao bì."""
import base64
import cv2
import numpy as np

def fit(image, maximum=640):
    height,width=image.shape[:2]
    if min(height,width)<32:
        raise ValueError('IMAGE_LAB_IMAGE_TOO_SMALL')
    scale=min(1.0,maximum/max(height,width))
    if scale==1:
        return image.copy()
    return cv2.resize(image,(max(1,round(width*scale)),max(1,round(height*scale))),interpolation=cv2.INTER_AREA)

class Steps:
    def __init__(self):
        self.items=[]
        self.total_bytes=0

    def add(self,title,image,explanation,operation,parameters=None,parents=None,metrics=None):
        # Ảnh PNG minh họa được giới hạn kích thước và không bao giờ ghi ra đĩa hay lưu trữ ngoài.
        height,width=image.shape[:2]
        if max(height,width)>640:
            image=cv2.resize(image,(round(width*640/max(height,width)),round(height*640/max(height,width))))
        success,encoded=cv2.imencode('.png',image,[cv2.IMWRITE_PNG_COMPRESSION,6])
        if not success:raise ValueError('IMAGE_LAB_ENCODE_FAILED')
        self.total_bytes+=len(encoded)
        if self.total_bytes>8*1024*1024:raise ValueError('IMAGE_LAB_OUTPUT_TOO_LARGE')
        number=len(self.items)+1
        self.items.append({'number':number,'title':title,'explanation':explanation,'operation':operation,
                           'parameters':parameters or {},'fromSteps':parents if parents is not None else ([number-1] if number>1 else []),
                           'width':image.shape[1],'height':image.shape[0],
                           'image':'data:image/png;base64,'+base64.b64encode(encoded).decode('ascii'),
                           'metrics':metrics or {}})
        return number

