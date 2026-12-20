"""Cơ chế 15: thuật toán để vừa đọc code vừa đối chiếu ảnh demo.

Các phép biến đổi tạo ảnh cho giao diện. Các thao tác nội bộ có chú thích riêng.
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


def normalize_light(gray):
    """Giảm chênh lệch chiếu sáng bằng Retinex một thang trên ảnh xám."""
    light = gray.astype(np.float32) + 1.0
    # Làm mờ để ước lượng ánh sáng nền rồi lấy hiệu trong miền log.
    sigma = max(5.0, min(gray.shape) / 12.0)
    illumination = cv2.GaussianBlur(light, (0, 0), sigma)
    residual = np.log(light) - np.log(illumination)
    # Trộn nhẹ phần phản xạ vào ảnh để giữ mức sáng tổng thể.
    reflectance = np.clip(128.0 + residual * 96.0, 0, 255)
    return (0.8 * gray + 0.2 * reflectance).astype(np.uint8)


def prepare_detection(image):
    """Tạo các ảnh trung gian cho bộ dò Haar."""
    # Chuyển ảnh màu thành một kênh độ sáng.
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    # Chỉnh Gamma theo độ sáng trung bình của ảnh.
    brightness = gray.mean()
    gamma = 0.8 if brightness < 90 else 1.2 if brightness > 180 else 1.0
    corrected = np.clip(255 * (gray.astype(np.float32) / 255) ** gamma, 0, 255).astype(np.uint8)
    # Khử các điểm nhiễu sáng/tối bằng cửa sổ trung vị nhỏ 3 × 3.
    median = cv2.medianBlur(corrected, 3)
    # Làm mượt và giữ biên bằng bộ lọc bilateral.
    smooth = cv2.bilateralFilter(median, 5, 25, 25)
    # Nội bộ: histogram đếm số pixel theo độ sáng.
    histogram = cv2.calcHist([smooth], [0], None, [256], [0, 256])
    # Cân bằng histogram toàn cục trên ảnh đã giảm nhiễu để so sánh.
    equal = cv2.equalizeHist(smooth)
    # Chuẩn hóa ánh sáng cục bộ trước khi tăng tương phản.
    retinex = normalize_light(smooth)
    # Áp dụng CLAHE lên ảnh đã giảm chênh lệch ánh sáng.
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(retinex)
    # Tạo bản Gaussian rồi dùng hiệu giữa hai ảnh để làm nét nhẹ.
    blurred = cv2.GaussianBlur(clahe, (0, 0), 1.0)
    enhanced = cv2.addWeighted(clahe, 1.3, blurred, -0.3, 0)
    return {
        'gray': gray, 'gamma': gamma, 'corrected': corrected, 'median': median,
        'smooth': smooth, 'histogram': histogram, 'equal': equal, 'retinex': retinex,
        'clahe': clahe, 'blurred': blurred, 'enhanced': enhanced,
    }


def scan_faces(cascade, image):
    """Quét ảnh, phóng to một lần nếu Haar bỏ sót vùng mặt nhỏ."""
    # Nội bộ: Haar trả khung [x, y, w, h].
    faces = cascade.detectMultiScale(image, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30))
    if len(faces):
        return faces, None

    # Phóng ảnh dò mặt tối đa gấp đôi, giới hạn cạnh dài 960 pixel.
    scale = min(2.0, 960 / max(image.shape))
    enlarged = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    found = cascade.detectMultiScale(enlarged, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30))
    if not len(found):
        return faces, None

    # Nội bộ: quy đổi hai góc của từng hộp về ảnh màu cùng hướng để vẽ và cắt.
    height, width = image.shape
    fx, fy = enlarged.shape[1] / width, enlarged.shape[0] / height
    boxes = []
    for x, y, w, h in found:
        left, top = int(np.floor(x / fx)), int(np.floor(y / fy))
        right = min(width, int(np.ceil((x + w) / fx)))
        bottom = min(height, int(np.ceil((y + h) / fy)))
        boxes.append((left, top, right - left, bottom - top))
    return boxes, enlarged


def detect_face(image):
    """Dò mặt với kích thước và hướng dự phòng, rồi tạo ảnh minh họa."""
    # Nội bộ: nạp bộ dò Haar đi kèm OpenCV.
    model_path = Path(cv2.data.haarcascades) / 'haarcascade_frontalface_default.xml'
    cascade = cv2.CascadeClassifier(str(model_path))
    if cascade.empty():
        raise RuntimeError('IMAGE_LAB_FACE_UNAVAILABLE')

    output = prepare_detection(image)
    faces, enlarged = scan_faces(cascade, output['enhanced'])
    rotation = 0
    if not len(faces):
        # Thử các góc vuông khi hướng hiện tại chưa dò được mặt.
        for degrees, rotate_code in (
            (90, cv2.ROTATE_90_CLOCKWISE),
            (-90, cv2.ROTATE_90_COUNTERCLOCKWISE),
            (180, cv2.ROTATE_180),
        ):
            candidate = cv2.rotate(image, rotate_code)
            prepared = prepare_detection(candidate)
            found, zoom = scan_faces(cascade, prepared['enhanced'])
            if len(found):
                image, output, faces, enlarged = candidate, prepared, found, zoom
                rotation = degrees
                break

    # Vẽ các hộp trên bản sao ảnh màu sau khi chọn hướng.
    output.update(
        source=image, rotation=rotation, enlarged=enlarged, faces=faces,
        marked=draw_boxes(image, faces), location=None,
    )
    # Nội bộ: lấy tọa độ khi có đúng một mặt.
    if len(faces) != 1:
        return output
    x, y, w, h = [int(value) for value in faces[0]]
    # Cắt vùng mặt thành ảnh riêng rồi chuẩn hóa cho phần xem trước.
    face_region = image[y:y+h, x:x+w]
    crop = normalize_face(face_region)
    return {**output, 'face_region': face_region, 'crop': crop, 'location': (y, x+w, y+h, x)}


def align_face(rgb, location, landmarks):
    """Xoay và đưa hai mắt về vị trí chuẩn bằng phép biến đổi tương tự."""
    eyes = []
    for group in landmarks:
        if group.get('left_eye') and group.get('right_eye'):
            eyes = sorted([
                np.mean(group['left_eye'], axis=0),
                np.mean(group['right_eye'], axis=0),
            ], key=lambda eye: eye[0])
            break
    if not eyes:
        return None

    left_eye, right_eye = eyes
    delta = right_eye - left_eye
    separation = np.linalg.norm(delta)
    top, right, bottom, left = location
    if not np.isfinite(separation) or separation < max(4, 0.15 * (right - left)):
        return None

    # Căn hai mắt cùng hàng và cách nhau 56 pixel trong ảnh 192 × 192.
    angle = np.degrees(np.arctan2(delta[1], delta[0]))
    center = tuple((left_eye + right_eye) / 2)
    matrix = cv2.getRotationMatrix2D(center, angle, 56.0 / separation)
    matrix[:, 2] += np.array([96, 72]) - center

    # Nội bộ: chuyển hộp Haar sang tọa độ ảnh đã căn để encoder biết vùng mặt.
    corners = np.array([[[left, top], [right, top], [right, bottom], [left, bottom]]], dtype=np.float32)
    shifted = cv2.transform(corners, matrix)[0]
    x0, y0 = np.maximum(0, np.floor(shifted.min(axis=0))).astype(int)
    x1, y1 = np.minimum(192, np.ceil(shifted.max(axis=0))).astype(int)
    if x1 - x0 < 16 or y1 - y0 < 16:
        return None

    # Tạo bản màu đã căn chỉnh để xem và đưa vào bộ trích đặc trưng.
    aligned = cv2.warpAffine(rgb, matrix, (192, 192), borderMode=cv2.BORDER_REPLICATE)
    return aligned, (int(y0), int(x1), int(y1), int(x0))


def encode_face(recognition, rgb, location):
    """Trích vector 128 chiều từ ảnh màu và vùng mặt đã biết."""
    # Nội bộ: thư viện dùng tọa độ hộp mặt để trích vector.
    encodings = recognition.face_encodings(rgb, known_face_locations=[location], model='small')
    if len(encodings) != 1 or len(encodings[0]) != 128 or not np.isfinite(encodings[0]).all():
        raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
    return encodings[0]


def compare_vectors(first, second):
    """Khoảng cách nhỏ gợi ý tương đồng; không phải phần trăm hay kết luận định danh."""
    # Nội bộ: tính khoảng cách Euclidean giữa hai vector.
    distance = float(np.linalg.norm(first - second))
    if not np.isfinite(distance):
        raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
    # Nội bộ: so với ngưỡng 0.45 để đưa ra gợi ý đối chiếu.
    similar = distance < 0.45
    return distance, similar
