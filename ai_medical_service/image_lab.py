"""Cơ chế 15: đúng 17 thẻ thao tác, trùng số 01–17 trong face_processing.py.
Thao tác dữ liệu/model hiển thị thông tin, không tạo ảnh xử lý giả.
"""
from pathlib import Path
import base64
import cv2
import numpy as np
from image_steps import fit
from face_processing import normalize_face, detect_face, encode_face, compare_vectors


def catalog():
    return [{'id': 'face', 'number': 15, 'title': 'Phát hiện và đối chiếu khuôn mặt', 'purpose': '17 thao tác riêng: ảnh, nạp model, tọa độ, đặc trưng và kết quả đối chiếu.', 'application': 'Ảnh chân dung rõ, một người; không cập nhật eKYC'}]


def feature_plot(vector):
    frame = np.full((240, 640, 3), 255, np.uint8)
    low, high = float(vector.min()), float(vector.max())
    scale = max(high - low, 1e-8)
    points = np.array([[20 + round(i * 600 / 127), 195 - round((float(v) - low) / scale * 150)] for i, v in enumerate(vector)], np.int32)
    cv2.polylines(frame, [points], False, (140, 110, 10), 1)
    cv2.putText(frame, '128-D feature: display scaled', (20, 23), cv2.FONT_HERSHEY_SIMPLEX, .55, (30, 30, 30), 1)
    return frame


def histogram_plot(histogram):
    """Vẽ số pixel theo mức sáng; đây là biểu đồ, không phải ảnh dùng dò mặt."""
    frame = np.full((240, 560, 3), 255, np.uint8)
    counts = histogram.reshape(-1)
    maximum = max(float(counts.max()), 1.0)
    points = np.array([[24 + 2*i, 205-round(float(value)/maximum*170)] for i,value in enumerate(counts)], np.int32)
    cv2.polylines(frame, [points], False, (120, 80, 10), 2)
    cv2.putText(frame, 'Gray levels 0-255 / relative count', (20, 22), cv2.FONT_HERSHEY_SIMPLEX, .5, (30, 30, 30), 1)
    return frame


class FaceSteps:
    """Đóng gói thẻ ảnh/thông tin riêng; không thay helper của OCR và bao bì."""
    def __init__(self):
        self.items = []
        self.total_bytes = 0

    def add(self, title, explanation, operation, images=None, details=None, parents=None, skipped=False, metrics=None):
        pictures = []
        for label, image in images or []:
            success, encoded = cv2.imencode('.png', image, [cv2.IMWRITE_PNG_COMPRESSION, 6])
            if not success:
                raise ValueError('IMAGE_LAB_ENCODE_FAILED')
            self.total_bytes += len(encoded)
            if self.total_bytes > 8 * 1024 * 1024:
                raise ValueError('IMAGE_LAB_OUTPUT_TOO_LARGE')
            pictures.append({'label': label, 'image': 'data:image/png;base64,' + base64.b64encode(encoded).decode('ascii'), 'width': image.shape[1], 'height': image.shape[0]})
        number = len(self.items) + 1
        primary = pictures[0] if pictures else {}
        self.items.append({'number': number, 'title': title, 'explanation': explanation, 'operation': operation, 'kind': 'image' if pictures else 'information', 'status': 'skipped' if skipped else 'completed', 'images': pictures, 'details': details or {}, 'parameters': {}, 'metrics': metrics or {}, 'fromSteps': parents or [], 'image': primary.get('image'), 'width': primary.get('width', 0), 'height': primary.get('height', 0)})


def process_image(image, mechanism='face', reference=None):
    """Một ảnh hoặc hai ảnh đều có 17 thẻ; thao tác chưa đủ dữ liệu ghi Chưa thực hiện."""
    if mechanism != 'face':
        raise ValueError('IMAGE_LAB_MECHANISM_INVALID')
    source = fit(image)
    ref = fit(reference) if reference is not None else None
    inputs = [('Ảnh chính', source)] + ([('Ảnh đối chiếu', ref)] if ref is not None else [])
    steps = FaceSteps()
    warnings = []
    vectors = []
    rgb_images = []
    try:
        outputs = [(label, picture, detect_face(picture)) for label, picture in inputs]
        steps.add('Chuyển ảnh xám', 'Mỗi ảnh màu được gộp về một kênh sáng; hai ảnh nằm trong cùng thao tác 01.', 'gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)', images=[(label, output['gray']) for label, _, output in outputs])
        steps.add('Hiệu chỉnh Gamma', 'Ảnh tối dùng gamma=0.8, quá sáng dùng 1.2, còn lại giữ 1.0. Không lấy lại chi tiết đã cháy sáng.', 'corrected = np.clip(255 * (gray.astype(np.float32) / 255) ** gamma, 0, 255).astype(np.uint8)', images=[(label, output['corrected']) for label, _, output in outputs], details={label: {'Gamma': output['gamma'], 'Sáng trung bình trước': round(float(output['gray'].mean()), 2)} for label, _, output in outputs}, parents=[1])
        steps.add('Giảm nhiễu bilateral', 'Làm mượt nhẹ, hạn chế trộn pixel khác mức sáng để cố giữ đường nét; vẫn có thể mất chi tiết.', 'smooth = cv2.bilateralFilter(corrected, 5, 25, 25)', images=[(label, output['smooth']) for label, _, output in outputs], details={'Đường kính': 5, 'sigmaColor': 25, 'sigmaSpace': 25}, parents=[2])
        steps.add('Quan sát histogram', 'Biểu đồ số pixel theo mức sáng của ảnh đã giảm nhiễu. Tính/vẽ histogram không biến đổi ảnh và không đưa biểu đồ vào bộ dò mặt.', 'histogram = cv2.calcHist([smooth], [0], None, [256], [0, 256])', images=[(label, histogram_plot(output['histogram'])) for label, _, output in outputs], parents=[3])
        steps.add('Cân bằng histogram toàn cục — nhánh so sánh', 'Lấy ảnh mượt bước03 để so sánh. Kết quả equal không truyền tiếp vào CLAHE hay bộ dò mặt trong luồng này.', 'equal = cv2.equalizeHist(smooth)', images=[(label, output['equal']) for label, _, output in outputs], parents=[3])
        steps.add('CLAHE — nhánh dùng tiếp', 'Cũng lấy ảnh mượt bước03, độc lập với equal bước05. Lưới8x8 và clipLimit2.0 tăng tương phản cục bộ có giới hạn.', 'clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(smooth)', images=[(label, output['clahe']) for label, _, output in outputs], parents=[3])
        steps.add('Làm nét nhẹ', 'Unsharp masking tăng chi tiết khoảng0.3 lần; có thể tăng nhiễu/halo và không phục hồi ảnh quá mờ. Chưa có bằng chứng mọi ảnh nhận diện tốt hơn.', 'enhanced = cv2.addWeighted(clahe, 1.3, cv2.GaussianBlur(clahe, (0, 0), 1.0), -0.3, 0)', images=[(label, output['enhanced']) for label, _, output in outputs], parents=[6])
        steps.add('Lấy đường dẫn model Haar', 'Đây là thao tác chuẩn bị đường dẫn, không sinh ảnh mới.', "model_path = Path(cv2.data.haarcascades) / 'haarcascade_frontalface_default.xml'", details={'File model': 'haarcascade_frontalface_default.xml', 'Nguồn': 'Model đi kèm OpenCV', 'Tìm thấy file': (Path(cv2.data.haarcascades) / 'haarcascade_frontalface_default.xml').is_file()})
        steps.add('Nạp bộ phát hiện', 'Nạp bộ dò có sẵn, không huấn luyện model mới.', 'cascade = cv2.CascadeClassifier(str(model_path))', details={'Trạng thái nạp': 'Thành công', 'Bộ dò': 'OpenCV Haar Cascade'}, parents=[8])
        detections = {label: {'Số mặt': len(output['faces']), 'Các khung [x,y,w,h]': output['faces'].tolist() if hasattr(output['faces'], 'tolist') else []} for label, _, output in outputs}
        steps.add('Phát hiện khuôn mặt', 'Kết quả thuật toán là danh sách khung; bước 11 mới vẽ khung lên ảnh.', 'faces = cascade.detectMultiScale(enhanced, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30))', details=detections, parents=[7, 9])
        steps.add('Vẽ khung khuôn mặt', 'Vẽ các khung phát hiện được lên bản sao; không sửa ảnh gốc.', 'marked = draw_boxes(image, faces)', images=[(label, output['marked']) for label, _, output in outputs], parents=[10])
        coordinates = {}
        crops = []
        for label, _, output in outputs:
            if output['location'] is None:
                coordinates[label] = 'Chưa lấy: cần đúng một mặt'
                warnings.append(label + ': cần đúng một mặt rõ để lấy tọa độ và đối chiếu.')
            else:
                top, right, bottom, left = output['location']
                coordinates[label] = {'x': left, 'y': top, 'w': right-left, 'h': bottom-top}
                crops.append((label, output['crop']))
        steps.add('Lấy tọa độ mặt', 'Chỉ lấy tọa độ khi đúng một mặt; không tự chọn một người khi có nhiều mặt.', 'x, y, w, h = [int(value) for value in faces[0]]', details=coordinates, parents=[10], skipped=not crops)
        steps.add('Cắt và chuẩn hóa vùng mặt', 'Giữ tỷ lệ vào khung 160 × 160 để trình bày; vector vẫn lấy từ RGB màu gốc và khung mặt mới, không lấy từ nhánh làm nét hay biểu đồ; tiền xử lý mới tác động bộ dò, không đổi model vector.', 'crop = normalize_face(image[y:y+h, x:x+w])', images=crops, details={'Kích thước hiển thị': '160 × 160'}, parents=[12], skipped=not crops)
        ready = ref is not None and all(output['location'] is not None for _, _, output in outputs)
        if not ready:
            reason = 'Cần hai ảnh, mỗi ảnh đúng một khuôn mặt, để đối chiếu.'
            specifications = [
                ('Tìm mốc khuôn mặt', "landmarks = recognition.face_landmarks(rgb, [location], model='small')", [12]),
                ('Tạo vector 128 chiều', "encodings = recognition.face_encodings(rgb, known_face_locations=[location], model='small')", [12, 14]),
                ('Tính khoảng cách Euclidean', 'distance = float(np.linalg.norm(first - second))', [15]),
                ('So sánh với ngưỡng 0.45', 'similar = distance < 0.45', [16]),
            ]
            for title, operation, parents in specifications:
                steps.add(title, reason + ' Chưa thực hiện, không hiển thị kết quả giả.', operation, details={'Lý do': reason}, parents=parents, skipped=True)
            warnings.append(reason)
            summary = {'referenceProvided': ref is not None, 'faceDetected': outputs[0][2]['location'] is not None, 'comparisonPerformed': False}
        else:
            try:
                import face_recognition as recognition
            except ImportError as error:
                raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE') from error
            annotated = []
            for label, picture, output in outputs:
                rgb = cv2.cvtColor(picture, cv2.COLOR_BGR2RGB)
                rgb_images.append(rgb)
                location = output['location']
                landmarks, vector = encode_face(recognition, rgb, location)
                vectors.append(vector)
                marked = picture.copy()
                for group in landmarks:
                    for points in group.values():
                        for x, y in points:
                            cv2.circle(marked, (int(x), int(y)), 2, (0, 0, 255), -1)
                top, right, bottom, left = location
                annotated.append((label, normalize_face(marked[top:bottom, left:right])))
            steps.add('Tìm mốc khuôn mặt', 'Các chấm đánh dấu mốc mắt/mũi do model tìm được; đây không phải phép xác định danh tính.', "landmarks = recognition.face_landmarks(rgb, [location], model='small')", images=annotated, parents=[12])
            steps.add('Tạo vector 128 chiều', 'Hai biểu đồ là hai vector; trục được co giãn để xem, phép so sánh dùng số gốc.', "encodings = recognition.face_encodings(rgb, known_face_locations=[location], model='small')", images=[(label, feature_plot(vector)) for (label, _, _), vector in zip(outputs, vectors)], details={'Số chiều mỗi vector': 128}, parents=[12, 14])
            distance, similar = compare_vectors(vectors[0], vectors[1])
            steps.add('Tính khoảng cách Euclidean', 'Đây là một số đo khoảng cách, không phải phần trăm giống nhau; chưa kết luận ở thao tác này.', 'distance = float(np.linalg.norm(first - second))', metrics={'distance': round(distance, 4)}, details={'Công thức': 'Căn của tổng bình phương hiệu hai vector'}, parents=[15])
            pair = np.hstack([output['crop'] for _, _, output in outputs])
            cv2.rectangle(pair, (0, 0), (pair.shape[1]-1, pair.shape[0]-1), (0, 160, 0) if similar else (0, 0, 220), 3)
            steps.add('So sánh với ngưỡng 0.45', 'Bước 17 mới đưa gợi ý tương đồng theo khoảng cách < 0.45; không phải kết luận pháp lý, không có liveness.', 'similar = distance < 0.45', images=[('Kết quả đối chiếu', pair)], details={'Ngưỡng nghiên cứu': 0.45, 'Quy tắc': 'Khoảng cách < 0.45'}, metrics={'similar': bool(similar)}, parents=[16])
            warnings.append('Đối chiếu học thuật, không cập nhật eKYC. Chọn cùng một ảnh hai lần không chứng minh độ chính xác thực tế.')
            summary = {'referenceProvided': True, 'comparisonPerformed': True, 'distance': round(distance, 4), 'threshold': .45, 'similar': bool(similar)}
        return {'mechanism': catalog()[0], 'input': {'originalHeight': image.shape[0], 'originalWidth': image.shape[1], 'width': source.shape[1], 'height': source.shape[0], 'resized': image.shape[:2] != source.shape[:2]}, 'steps': steps.items, 'warnings': warnings, 'summary': summary, 'notice': '17 thao tác không tính lặp; mỗi thao tác có thể chứa kết quả hai ảnh. Không ghi DB/IPFS/blockchain và không cập nhật trạng thái eKYC.'}
    finally:
        source.fill(0)
        if ref is not None:
            ref.fill(0)
        for value in rgb_images + vectors:
            value.fill(0)
