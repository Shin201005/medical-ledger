import os
from identity_fields import parse_ocr_detections, merge_field_passes
import threading
import cv2
import numpy as np
from imaging import card_pipeline

OCR_PIPELINE_VERSION = "ekyc-ocr-v2-original-first"

_reader = None
_lock = threading.Lock()

def reader():
    global _reader
    with _lock:
        if _reader is None:
            import easyocr
            _reader = easyocr.Reader(['vi', 'en'], gpu=False, model_storage_directory=os.getenv('OCR_MODEL_DIR', '/models'), download_enabled=os.getenv('OCR_ALLOW_DOWNLOAD', 'false') == 'true')
    return _reader

def extract_identity(card):
    engine = reader()
    original = parse_ocr_detections(engine.readtext(card, detail=1))
    if all(original.values()):
        return original
    processed = card_pipeline(card)
    try:
        fallback = parse_ocr_detections(engine.readtext(processed, detail=1))
    finally:
        processed.fill(0)
    passes = [original, fallback]
    merged = merge_field_passes(passes)
    if all(merged.values()):
        return merged
    # Phóng to ảnh nhỏ để EasyOCR không bỏ sót ô đơn ký tự (ví dụ chữ số '4' trên thẻ BHYT).
    max_side = max(card.shape[:2])
    if max_side < 1800:
        scale = min(2.0, 1800.0 / max_side)
        upscaled = cv2.resize(card, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        try:
            passes.append(parse_ocr_detections(engine.readtext(upscaled, detail=1, min_size=10)))
        finally:
            upscaled.fill(0)
        merged = merge_field_passes(passes)
        if all(merged.values()):
            return merged
    if getattr(card, 'ndim', 0) != 3 or card.shape[2] < 3:
        return merged
    # Kênh đỏ làm mờ watermark/con dấu đỏ nhưng vẫn giữ chữ đen sắc nét.
    red_channel = card[:, :, 2].copy()
    try:
        passes.append(parse_ocr_detections(engine.readtext(red_channel, detail=1)))
    finally:
        red_channel.fill(0)
    return merge_field_passes(passes)


def find_card_face_after_enhancement(recognition, card, card_rgb):
    """Tìm đúng một ảnh chân dung trên bản đã tăng cường, rồi trích đặc trưng từ ảnh màu gốc."""
    from face_processing import prepare_detection
    from image_steps import fit

    if min(card.shape[:2]) < 32:
        return []
    source = fit(card, maximum=1280)
    prepared = {}
    enhanced_rgb = None
    try:
        prepared = prepare_detection(source)
        enhanced_rgb = cv2.cvtColor(prepared["enhanced"], cv2.COLOR_GRAY2RGB)
        faces = recognition.face_locations(enhanced_rgb)
        if len(faces) != 1:
            return []

        # Khung vừa dò thuộc ảnh đã thu nhỏ; quy đổi tọa độ về ảnh gốc.
        top, right, bottom, left = faces[0]
        height, width = card.shape[:2]
        sy, sx = height / source.shape[0], width / source.shape[1]
        location = (
            max(0, round(top * sy)),
            min(width, round(right * sx)),
            min(height, round(bottom * sy)),
            max(0, round(left * sx)),
        )
        top, right, bottom, left = location
        if top >= bottom or left >= right:
            return []
        return recognition.face_encodings(card_rgb, known_face_locations=[location])
    finally:
        if enhanced_rgb is not None:
            enhanced_rgb.fill(0)
        for value in prepared.values():
            if isinstance(value, np.ndarray):
                value.fill(0)
        source.fill(0)


def verify(card, selfie=None):
    fields = extract_identity(card)
    if selfie is None:
        return {
            **fields,
            "face_match": None,
            "face_distance": None,
            "reason": "SELFIE_NOT_PROVIDED",
            "status": "MANUAL_REVIEW_NEEDED",
        }
    import face_recognition

    card_rgb = cv2.cvtColor(card, cv2.COLOR_BGR2RGB)
    selfie_rgb = None
    try:
        selfie_rgb = cv2.cvtColor(selfie, cv2.COLOR_BGR2RGB)
        card_faces = face_recognition.face_encodings(card_rgb)
        selfie_faces = face_recognition.face_encodings(selfie_rgb)

        # Chỉ thử lại khi chưa thấy ảnh chân dung trên thẻ; không tự chọn một trong nhiều khuôn mặt.
        enhanced_detection = False
        if len(card_faces) == 0 and len(selfie_faces) == 1:
            card_faces = find_card_face_after_enhancement(
                face_recognition, card, card_rgb,
            )
            enhanced_detection = len(card_faces) == 1

        if len(card_faces) != 1 or len(selfie_faces) != 1:
            return {
                **fields,
                "face_match": False,
                "face_distance": None,
                "reason": "ONE_FACE_REQUIRED_OR_CARD_WITHOUT_PORTRAIT",
                "status": "MANUAL_REVIEW_NEEDED",
            }

        distance = float(face_recognition.face_distance([card_faces[0]], selfie_faces[0])[0])
        return {
            **fields,
            "face_match": distance < 0.55,
            "face_distance": round(distance, 4),
            "card_face_enhanced": enhanced_detection,
            "reason": "REVIEW_REQUIRED" if distance < 0.55 else "LOW_SIMILARITY",
            "status": "MANUAL_REVIEW_NEEDED" if enhanced_detection else "REVIEW_REQUIRED",
        }
    finally:
        card_rgb.fill(0)
        if selfie_rgb is not None:
            selfie_rgb.fill(0)
