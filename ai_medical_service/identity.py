import os
from identity_fields import parse_ocr_detections, merge_field_passes
import threading
import cv2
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
    return merge_field_passes([original, fallback])


def verify(card, selfie):
    import face_recognition
    fields = extract_identity(card)
    card_faces = face_recognition.face_encodings(cv2.cvtColor(card, cv2.COLOR_BGR2RGB))
    selfie_faces = face_recognition.face_encodings(cv2.cvtColor(selfie, cv2.COLOR_BGR2RGB))
    # Multiple faces and absent portrait must never auto-pass.
    if len(card_faces) != 1 or len(selfie_faces) != 1:
        return {'face_match': False, 'face_distance': None, **fields, 'reason': 'ONE_FACE_REQUIRED_OR_CARD_WITHOUT_PORTRAIT', 'status': 'MANUAL_REVIEW_NEEDED'}
    distance = float(face_recognition.face_distance([card_faces[0]], selfie_faces[0])[0])
    return {'face_match': distance < 0.45, 'face_distance': round(distance, 4), **fields, 'reason': 'REVIEW_REQUIRED' if distance < 0.45 else 'LOW_SIMILARITY', 'status': 'REVIEW_REQUIRED'}
