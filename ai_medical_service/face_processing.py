"""Cơ chế 15: thuật toán để vừa đọc code vừa đối chiếu ảnh demo.

17 thao tác có chú thích; các phép xử lý chính nằm trên từng dòng. Không có DB/API/HTML trong file này.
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
    """Bước01–13: tiền xử lý, so sánh hai nhánh tương phản và phát hiện mặt."""
    # 01. Chuyển ảnh màu sang ảnh xám.
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    # 02. Gamma: sáng hơn nếu ảnh tối, tối hơn nếu quá sáng; ảnh vừa sáng giữ gamma=1.
    gamma = 0.8 if gray.mean() < 90 else 1.2 if gray.mean() > 180 else 1.0
    corrected = np.clip(255 * (gray.astype(np.float32) / 255) ** gamma, 0, 255).astype(np.uint8)
    # 03. Giảm nhiễu nhẹ, cố giữ biên bằng bilateral.
    smooth = cv2.bilateralFilter(corrected, 5, 25, 25)
    # 04. Tính histogram để quan sát, không thay đổi ảnh.
    histogram = cv2.calcHist([smooth], [0], None, [256], [0, 256])
    # 05. Nhánh so sánh: cân bằng histogram toàn cục trên ảnh mượt.
    equal = cv2.equalizeHist(smooth)
    # 06. Nhánh dùng tiếp: CLAHE cũng lấy ảnh mượt, KHÔNG lấy ảnh equal.
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(smooth)
    # 07. Làm nét nhẹ: gốc +0.3*(gốc - Gaussian), có thể làm rõ cả nhiễu.
    enhanced = cv2.addWeighted(clahe, 1.3, cv2.GaussianBlur(clahe, (0, 0), 1.0), -0.3, 0)
    # 08. Lấy đường dẫn model Haar có sẵn.
    model_path = Path(cv2.data.haarcascades) / 'haarcascade_frontalface_default.xml'
    # 09. Nạp bộ phát hiện, không huấn luyện mới.
    cascade = cv2.CascadeClassifier(str(model_path))
    if cascade.empty():
        raise RuntimeError('IMAGE_LAB_FACE_UNAVAILABLE')
    # 10. Tìm khung mặt trên nhánh CLAHE đã làm nét nhẹ.
    faces = cascade.detectMultiScale(enhanced, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30))
    # 11. Vẽ khung trên ảnh màu gốc để quan sát vị trí.
    marked = draw_boxes(image, faces)
    output = {'gray': gray, 'gamma': gamma, 'corrected': corrected, 'smooth': smooth, 'histogram': histogram, 'equal': equal, 'clahe': clahe, 'enhanced': enhanced, 'faces': faces, 'marked': marked, 'location': None}
    if len(faces) != 1:
        return output
    # 12. Chỉ lấy tọa độ khi đúng một mặt.
    x, y, w, h = [int(value) for value in faces[0]]
    # 13. Cắt và chuẩn hóa vùng màu gốc để hiển thị.
    crop = normalize_face(image[y:y+h, x:x+w])
    return {**output, 'crop': crop, 'location': (y, x+w, y+h, x)}


def encode_face(recognition, rgb, location):
    """Một ảnh, một vùng mặt → landmarks và vector 128 chiều từ model sẵn có."""
    # 14. Tìm các mốc mắt, mũi trên ảnh RGB gốc.
    landmarks = recognition.face_landmarks(rgb, [location], model='small')
    # 15. Trích vector đặc trưng 128 chiều bằng model có sẵn.
    encodings = recognition.face_encodings(rgb, known_face_locations=[location], model='small')
    if len(encodings) != 1 or len(encodings[0]) != 128 or not np.isfinite(encodings[0]).all():
        raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
    return landmarks, encodings[0]


def compare_vectors(first, second):
    """Khoảng cách nhỏ gợi ý tương đồng; không phải phần trăm hay kết luận định danh."""
    # 16. Tính khoảng cách Euclidean giữa hai vector.
    distance = float(np.linalg.norm(first - second))
    if not np.isfinite(distance):
        raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
    # 17. So với ngưỡng nghiên cứu 0.45; không có liveness.
    similar = distance < 0.45
    return distance, similar
