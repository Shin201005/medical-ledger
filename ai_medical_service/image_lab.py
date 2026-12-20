"""Trình bày các bước ảnh và thông tin của bài thực hành khuôn mặt."""
import base64
import cv2
import numpy as np
from image_steps import fit
from face_processing import align_face, compare_vectors, detect_face, encode_face, normalize_face


def catalog():
    return [{'id': 'face', 'number': 15, 'title': 'Phát hiện và đối chiếu khuôn mặt', 'purpose': 'Theo dõi từng bước xử lý ảnh, dò mặt và đối chiếu.', 'application': 'Ảnh chân dung rõ, một người; không cập nhật eKYC'}]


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
    """Đóng gói các ảnh kết quả thành thẻ theo thứ tự xử lý."""
    def __init__(self):
        self.items = []
        self.total_bytes = 0

    def add(self, title, explanation, operation, images=(), details=None, parents=None, skipped=None, metrics=None):
        pictures = []
        for label, image in images:
            # Giới hạn dung lượng PNG xem trước khi trả toàn bộ các thẻ.
            while True:
                success, encoded = cv2.imencode('.png', image, [cv2.IMWRITE_PNG_COMPRESSION, 6])
                if not success:
                    raise ValueError('IMAGE_LAB_ENCODE_FAILED')
                if len(encoded) <= 192 * 1024:
                    break
                image = cv2.resize(image, None, fx=0.75, fy=0.75, interpolation=cv2.INTER_AREA)
            self.total_bytes += len(encoded)
            if self.total_bytes > 8 * 1024 * 1024:
                raise ValueError('IMAGE_LAB_OUTPUT_TOO_LARGE')
            pictures.append({'label': label, 'image': 'data:image/png;base64,' + base64.b64encode(encoded).decode('ascii'), 'width': image.shape[1], 'height': image.shape[0]})
        number = len(self.items) + 1
        primary = pictures[0] if pictures else {}
        self.items.append({'number': number, 'title': title, 'explanation': explanation, 'operation': operation, 'kind': 'image' if pictures else 'information', 'status': 'skipped' if skipped else 'completed', 'images': pictures, 'details': {**(details or {}), **({'Lý do': skipped} if skipped else {})}, 'parameters': {}, 'metrics': metrics or {}, 'fromSteps': parents or [], 'image': primary.get('image'), 'width': primary.get('width', 0), 'height': primary.get('height', 0)})
        return number


def process_image(image, mechanism='face', reference=None):
    """Trả các bước đã tạo ảnh và tóm tắt đối chiếu nếu đủ điều kiện."""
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
        outputs = [(label, detect_face(picture)) for label, picture in inputs]

        def add_image(title, explanation, operation, key, parents=None, details=None, skip_reason=None):
            # Các ảnh dùng cùng phép biến đổi được đặt trong một thẻ.
            pictures = [(label, output[key]) for label, output in outputs if output.get(key) is not None]
            return steps.add(title, explanation, operation, pictures, details=details, parents=parents,
                             skipped=skip_reason if not pictures else None)

        rotated = [(label, output) for label, output in outputs if output['rotation']]
        orientation = steps.add(
            'Xoay ảnh về đúng chiều',
            'Khi hướng ban đầu không có khung mặt, thử các góc ±90° và 180° rồi chọn hướng dò được.',
            'candidate = cv2.rotate(image, rotate_code)',
            [(label, output['source']) for label, output in rotated],
            details={label: {'Góc xoay': f"{output['rotation']}°"} for label, output in rotated},
            skipped=None if rotated else 'Không có ảnh nào cần dùng hướng xoay dự phòng.',
        )

        gray = add_image('Chuyển ảnh xám', 'Chuyển ảnh màu thành một kênh sáng.',
                         'gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)', 'gray',
                         [orientation])
        gamma = add_image('Hiệu chỉnh Gamma', 'Điều chỉnh sáng theo độ sáng trung bình của ảnh xám.',
                          'corrected = np.clip(255 * (gray.astype(np.float32) / 255) ** gamma, 0, 255).astype(np.uint8)',
                          'corrected', [gray], {label: {'Gamma': output['gamma']} for label, output in outputs})
        median = add_image('Khử nhiễu trung vị', 'Cửa sổ 3 × 3 giảm các đốm sáng hoặc tối nhỏ.',
                           'median = cv2.medianBlur(corrected, 3)', 'median', [gamma])
        smooth = add_image('Giảm nhiễu bilateral', 'Làm mượt nhẹ và giữ biên.',
                           'smooth = cv2.bilateralFilter(median, 5, 25, 25)', 'smooth', [median])
        steps.add('Quan sát histogram', 'Biểu đồ số pixel theo mức sáng của ảnh sau bilateral.',
                  'histogram = cv2.calcHist([smooth], [0], None, [256], [0, 256])',
                  images=[(label, histogram_plot(output['histogram'])) for label, output in outputs],
                  parents=[smooth])
        add_image('Cân bằng histogram toàn cục', 'Ảnh so sánh từ đầu ra bilateral.',
                  'equal = cv2.equalizeHist(smooth)', 'equal', [smooth])
        light = add_image('Chuẩn hóa ánh sáng Retinex', 'Ước lượng ánh sáng nền bằng Gaussian, rồi trộn nhẹ phần phản xạ vào ảnh xám.',
                          'retinex = normalize_light(smooth)', 'retinex', [smooth])
        clahe = add_image('Tăng tương phản bằng CLAHE', 'Tăng tương phản cục bộ sau khi chuẩn hóa ánh sáng.',
                          'clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(retinex)', 'clahe', [light])
        blur = add_image('Làm mờ Gaussian', 'Tạo ảnh mờ từ CLAHE để dùng khi làm nét.',
                         'blurred = cv2.GaussianBlur(clahe, (0, 0), 1.0)', 'blurred', [clahe])
        sharp = add_image('Làm nét nhẹ', 'Cộng 30% chênh lệch giữa ảnh CLAHE và bản Gaussian.',
                          'enhanced = cv2.addWeighted(clahe, 1.3, blurred, -0.3, 0)', 'enhanced', [clahe, blur])
        model_path = steps.add(
            'Lấy đường dẫn model Haar', 'Tìm tệp model đi kèm OpenCV.',
            "model_path = Path(cv2.data.haarcascades) / 'haarcascade_frontalface_default.xml'",
            details={'File model': 'haarcascade_frontalface_default.xml'},
        )
        model = steps.add('Nạp bộ phát hiện', 'Nạp bộ dò từ file model Haar.',
                          'cascade = cv2.CascadeClassifier(str(model_path))',
                          details={'Trạng thái nạp': 'Thành công'}, parents=[model_path])
        zoom = add_image('Phóng to để dò mặt nhỏ',
                         'Thử phóng ảnh dò tối đa gấp đôi khi Haar chưa tìm thấy mặt.',
                         'enlarged = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)',
                         'enlarged', [sharp], skip_reason='Lượt phóng to không được dùng cho kết quả cuối.')
        detected = steps.add(
            'Phát hiện khuôn mặt', 'Haar trả về số khuôn mặt và tọa độ từng khung.',
            'faces = cascade.detectMultiScale(image, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30))',
            details={label: {'Số mặt': len(output['faces']), 'Khung [x, y, rộng, cao]': np.asarray(output['faces']).tolist()}
                     for label, output in outputs},
            parents=[sharp, model, zoom],
        )
        add_image('Vẽ khung khuôn mặt', 'Vẽ các hộp Haar lên bản sao ảnh màu theo tọa độ đã quy đổi.',
                          'marked = draw_boxes(image, faces)', 'marked', [detected])

        # Chỉ cắt vùng mặt cho ảnh có đúng một khung được phát hiện.
        valid_faces = [output for _, output in outputs if output['location'] is not None]
        for label, output in outputs:
            if output['location'] is None:
                warnings.append(label + ': cần đúng một khuôn mặt để cắt vùng mặt và đối chiếu.')
        coordinates = {}
        for label, output in outputs:
            if output['location'] is not None:
                top, right, bottom, left = output['location']
                coordinates[label] = {'x': left, 'y': top, 'rộng': right - left, 'cao': bottom - top}
            else:
                coordinates[label] = 'Cần đúng một mặt.'
        location_step = steps.add('Lấy tọa độ mặt', 'Chỉ chọn vùng mặt khi ảnh có đúng một khung.',
                                  'x, y, w, h = [int(value) for value in faces[0]]',
                                  parents=[detected], details=coordinates, skipped=None if valid_faces else 'Không có ảnh nào có đúng một mặt.')
        region = add_image('Cắt vùng khuôn mặt', 'Lấy vùng mặt từ ảnh màu theo tọa độ đã chọn.',
                           'face_region = image[y:y+h, x:x+w]', 'face_region', [location_step],
                           skip_reason='Chưa có tọa độ vùng mặt.')
        crop = add_image('Chuẩn hóa vùng mặt', 'Giữ tỷ lệ vùng mặt và đặt vào khung 160 × 160 để quan sát.',
                         'crop = normalize_face(face_region)', 'crop', [region],
                         skip_reason='Chưa có ảnh vùng mặt.')

        # Đối chiếu cần hai ảnh, mỗi ảnh có đúng một mặt.
        summary = {
            'referenceProvided': ref is not None,
            'faceDetected': outputs[0][1]['location'] is not None,
            'comparisonPerformed': False,
        }
        annotated = []
        aligned_pictures = []
        comparison_reason = None
        alignment_reason = None
        if ref is not None and len(valid_faces) == 2:
            try:
                import face_recognition as recognition
            except ImportError as error:
                raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE') from error
            original_inputs = []
            aligned_faces = []
            for label, output in outputs:
                # Nội bộ: đổi thứ tự kênh để đưa ảnh màu vào thư viện và lấy mốc mắt, mũi.
                picture = output['source']
                rgb = cv2.cvtColor(picture, cv2.COLOR_BGR2RGB)
                rgb_images.append(rgb)
                location = output['location']
                landmarks = recognition.face_landmarks(rgb, [location], model='small')
                original_inputs.append((rgb, location))

                # Vẽ các mốc trên ảnh vùng mặt để người dùng thấy căn theo điểm nào.
                marked = picture.copy()
                for group in landmarks:
                    for points in group.values():
                        for x, y in points:
                            cv2.circle(marked, (int(x), int(y)), 2, (0, 0, 255), -1)
                top, right, bottom, left = location
                annotated.append((label, normalize_face(marked[top:bottom, left:right])))

                aligned = align_face(rgb, location, landmarks)
                if aligned is not None:
                    aligned_faces.append((label, aligned))
                    rgb_images.append(aligned[0])

            # Dùng cùng cách tiền xử lý cho cả hai ảnh trước khi tính vector.
            if len(aligned_faces) == 2:
                pairs = [aligned for _, aligned in aligned_faces]
                aligned_pictures = [(label, cv2.cvtColor(aligned[0], cv2.COLOR_RGB2BGR)) for label, aligned in aligned_faces]
            else:
                pairs = original_inputs
                alignment_reason = 'Thiếu mốc mắt phù hợp. Dùng hai ảnh màu trước khi căn để đối chiếu.'
                warnings.append(alignment_reason)

            for rgb, location in pairs:
                vectors.append(encode_face(recognition, rgb, location))
            distance, similar = compare_vectors(vectors[0], vectors[1])
            summary.update(comparisonPerformed=True, distance=round(distance, 4), threshold=.45, similar=bool(similar))
            warnings.append('Đối chiếu học thuật. Chọn cùng một ảnh hai lần không chứng minh độ chính xác thực tế.')
        else:
            comparison_reason = 'Cần hai ảnh, mỗi ảnh có đúng một khuôn mặt.'
            alignment_reason = comparison_reason

        marks = steps.add('Tìm và vẽ mốc khuôn mặt', 'Tìm các mốc như mắt và mũi rồi đánh dấu lên ảnh.',
                          "landmarks = recognition.face_landmarks(rgb, [location], model='small')",
                          images=annotated, parents=[region], skipped=comparison_reason)
        alignment = steps.add('Căn chỉnh khuôn mặt theo mắt', 'Đưa hai mắt về cùng hàng trong ảnh màu 192 × 192.',
                              'aligned = cv2.warpAffine(rgb, matrix, (192, 192), borderMode=cv2.BORDER_REPLICATE)',
                              images=aligned_pictures, parents=[region, marks], skipped=alignment_reason)
        features = steps.add('Tạo vector đặc trưng 128 chiều',
                             'Mỗi biểu đồ minh họa một vector. Phép đối chiếu dùng các giá trị gốc của vector.',
                             "encodings = recognition.face_encodings(rgb, known_face_locations=[location], model='small')",
                             images=[(label, feature_plot(vector)) for (label, _), vector in zip(outputs, vectors)],
                             parents=[location_step, alignment] if aligned_pictures else [location_step, marks],
                             skipped=comparison_reason)
        distance_step = steps.add('Tính khoảng cách Euclidean',
                                  'Đo khoảng cách giữa hai vector đặc trưng.',
                                  'distance = float(np.linalg.norm(first - second))',
                                  parents=[features], skipped=comparison_reason,
                                  metrics={'distance': summary['distance']} if vectors else None)
        comparison_pictures = []
        if vectors:
            # Ghép ảnh minh họa với viền màu theo gợi ý đối chiếu.
            pair = np.hstack([output['crop'] for _, output in outputs])
            color = (0, 160, 0) if summary['similar'] else (0, 0, 220)
            cv2.rectangle(pair, (0, 0), (pair.shape[1] - 1, pair.shape[0] - 1), color, 3)
            comparison_pictures.append(('Kết quả đối chiếu', pair))
        steps.add('So với ngưỡng 0.45', 'Khoảng cách dưới 0.45 cho ra gợi ý tương đồng.',
                  'similar = distance < 0.45', images=comparison_pictures, parents=[distance_step, crop],
                  skipped=comparison_reason, metrics={'similar': summary['similar']} if vectors else None)
        return {
            'mechanism': catalog()[0],
            'input': {'originalHeight': image.shape[0], 'originalWidth': image.shape[1], 'width': source.shape[1], 'height': source.shape[0], 'resized': image.shape[:2] != source.shape[:2]},
            'steps': steps.items,
            'warnings': warnings,
            'summary': summary,
            'notice': 'Ảnh thực hành không được lưu vào DB/IPFS và không cập nhật trạng thái eKYC.',
        }
    finally:
        source.fill(0)
        if ref is not None:
            ref.fill(0)
        for value in rgb_images + vectors:
            value.fill(0)
