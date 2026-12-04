"""Cơ chế 15: thuật toán để vừa đọc code vừa đối chiếu ảnh demo.

Mỗi thao tác chính nằm trên một dòng. Không có DB/API/HTML trong file này.
Haar tìm vị trí; face_recognition dùng model có sẵn để đối chiếu, không huấn luyện.
"""
from pathlib import Path
import cv2
import numpy as np

def normalize_face(crop):
    """Thu nhỏ/phóng giữ tỷ lệ và đặt vùng mặt vào khung đen 160 × 160."""
    h, w = crop.shape[:2]
    scale = 160 / max(h, w)
    result = np.zeros((160, 160, 3), np.uint8)
    small = cv2.resize(crop, (max(1, round(w * scale)), max(1, round(h * scale))))
    y = (160 - small.shape[0]) // 2
    x = (160 - small.shape[1]) // 2
    result[y:y + small.shape[0], x:x + small.shape[1]] = small
    return result

def draw_boxes(image, faces):
    """Vẽ tất cả khung mặt trên bản sao, không sửa ảnh gốc."""
    marked = image.copy()
    for x, y, w, h in faces:
        cv2.rectangle(marked, (int(x), int(y)), (int(x+w), int(y+h)), (0, 170, 70), 2)
    return marked


def detect_face(image):
    """Các dòng 01–08 tương ứng ảnh gốc, xám, cân bằng, khung và vùng cắt."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)  # 01. Ảnh xám
    equal = cv2.equalizeHist(gray)  # 02. Cân bằng sáng
    model_path = Path(cv2.data.haarcascades) / 'haarcascade_frontalface_default.xml'  # 03. Model Haar sẵn có
    cascade = cv2.CascadeClassifier(str(model_path))  # 04. Nạp bộ dò
    if cascade.empty():
        raise RuntimeError('IMAGE_LAB_FACE_UNAVAILABLE')
    faces = cascade.detectMultiScale(equal, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30))  # 05. Tìm mặt
    marked = draw_boxes(image, faces)  # 06. Vẽ khung
    if len(faces) != 1:
        return {'gray': gray, 'equal': equal, 'faces': faces, 'marked': marked, 'location': None}
    x, y, w, h = [int(value) for value in faces[0]]  # 07. Lấy tọa độ khi đúng một mặt
    crop = normalize_face(image[y:y+h, x:x+w])  # 08. Cắt và chuẩn hóa để hiển thị
    return {'gray': gray, 'equal': equal, 'faces': faces, 'marked': marked, 'crop': crop, 'location': (y, x+w, y+h, x)}


def encode_face(recognition, rgb, location):
    """Một ảnh, một vùng mặt → landmarks và vector 128 chiều từ model sẵn có."""
    landmarks = recognition.face_landmarks(rgb, [location], model='small')  # 09. Mốc mặt
    encodings = recognition.face_encodings(rgb, known_face_locations=[location], model='small')  # 10. Vector
    if len(encodings) != 1 or len(encodings[0]) != 128 or not np.isfinite(encodings[0]).all():
        raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
    return landmarks, encodings[0]


def compare_vectors(first, second):
    """Khoảng cách nhỏ gợi ý tương đồng; không phải phần trăm hay kết luận định danh."""
    distance = float(np.linalg.norm(first - second))  # 11. Khoảng cách Euclidean
    if not np.isfinite(distance):
        raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
    similar = distance < 0.45  # 12. Ngưỡng nghiên cứu, không có liveness
    return distance, similar
