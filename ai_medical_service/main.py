import os
import asyncio
import secrets
import importlib.util
from pathlib import Path
import cv2
from fastapi import FastAPI, File, UploadFile, Header, HTTPException, Depends, Form
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool
from imaging import decode, xray_pipeline
from csv_service import clean_csv

app = FastAPI(title='Medical AI', version='1.0.0')

def authorized(x_service_token: str = Header(default='')):
    expected = os.environ.get('AI_SERVICE_TOKEN', '')
    if not expected or not secrets.compare_digest(expected, x_service_token):
        raise HTTPException(401, 'SERVICE_AUTH_REQUIRED')

async def limited(file: UploadFile, maximum=10*1024*1024):
    try:
        value = await file.read(maximum+1)
        if len(value) > maximum: raise HTTPException(413, 'FILE_TOO_LARGE')
        return value
    finally:
        await file.close()

@app.get('/health')
def health():
    # Chỉ kiểm tra trạng thái sống; việc sẵn sàng model OCR kiểm tra riêng.
    models=Path(os.getenv('OCR_MODEL_DIR', '/models'))
    ready=bool(importlib.util.find_spec('easyocr') and importlib.util.find_spec('face_recognition') and models.exists() and list(models.glob('*.pth')))
    return {'status':'UP','inferenceReady':ready,'ocr_models':models.exists()}

@app.post('/api/medical-ekyc/verify', dependencies=[Depends(authorized)])
async def ekyc(card: UploadFile = File(...), selfie: UploadFile | None = File(None)):
    card_bytes = selfie_bytes = card_image = selfie_image = None
    try:
        card_bytes = await limited(card)
        card_image = decode(card_bytes)
        if selfie is not None:
            selfie_bytes = await limited(selfie)
            selfie_image = decode(selfie_bytes)
        from identity import verify
        return await run_in_threadpool(verify, card_image, selfie_image)
    except ValueError as e: raise HTTPException(422, str(e))
    except HTTPException: raise
    except Exception: raise HTTPException(503, 'AI_MODELS_UNAVAILABLE')
    finally:
        if card_image is not None: card_image.fill(0)
        if selfie_image is not None: selfie_image.fill(0)
        card_bytes = selfie_bytes = None

@app.post('/api/medical-image/enhance-xray', dependencies=[Depends(authorized)])
async def xray(file: UploadFile = File(...)):
    image = None
    try:
        image = decode(await limited(file))
        enhanced = await run_in_threadpool(xray_pipeline, image)
        success, encoded = cv2.imencode('.png', enhanced)
        if not success: raise ValueError('ENCODE_FAILED')
        return Response(encoded.tobytes(), media_type='image/png', headers={'X-Medical-Notice': 'Enhancement only, not diagnostic'})
    except ValueError as e: raise HTTPException(422, str(e))
    finally:
        if image is not None: image.fill(0)

@app.post('/api/lab/clean', dependencies=[Depends(authorized)])
async def csv(file: UploadFile = File(...)):
    try: return await run_in_threadpool(clean_csv, await limited(file, 5*1024*1024))
    except (ValueError, UnicodeError): raise HTTPException(422, 'INVALID_CSV')

@app.post('/api/products/ocr', dependencies=[Depends(authorized)])
async def product_ocr(file: UploadFile = File(...)):
    image = None
    try:
        image = decode(await limited(file, 5*1024*1024))
        from product_ocr import recognize
        return await run_in_threadpool(recognize, image)
    except ValueError as e:
        raise HTTPException(422, str(e))
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, 'AI_MODELS_UNAVAILABLE')
    finally:
        if image is not None:
            image.fill(0)


_image_lab_slots = asyncio.Semaphore(2)

@app.get('/api/image-lab/mechanisms', dependencies=[Depends(authorized)])
def image_lab_catalog():
    from image_lab import catalog
    return catalog()

@app.post('/api/image-lab/process', dependencies=[Depends(authorized)])
async def image_lab_process(mechanism: str = Form(...), file: UploadFile = File(...), reference: UploadFile | None = File(None)):
    image = ref_image = None
    try:
        from image_lab import process_image, catalog
        if mechanism not in [item['id'] for item in catalog()]:
            raise HTTPException(422, 'IMAGE_LAB_MECHANISM_INVALID')
        if reference is not None and mechanism != 'face':
            raise HTTPException(422, 'IMAGE_LAB_REFERENCE_NOT_ALLOWED')
        # Giới hạn đồng thời bộ nhớ ảnh giải mã và tác vụ CPU chạy song song.
        async with _image_lab_slots:
            image = decode(await limited(file, 5*1024*1024))
            if reference is not None:
                ref_image = decode(await limited(reference, 5*1024*1024))
            return await run_in_threadpool(process_image, image, mechanism, ref_image)
    except ValueError as error:
        raise HTTPException(422, str(error))
    except RuntimeError as error:
        if str(error) in ['IMAGE_LAB_FACE_UNAVAILABLE', 'IMAGE_LAB_FACE_MODEL_UNAVAILABLE']:
            raise HTTPException(503, str(error))
        raise HTTPException(503, 'IMAGE_LAB_UNAVAILABLE')
    except cv2.error:
        raise HTTPException(422, 'IMAGE_LAB_IMAGE_INVALID')
    finally:
        if image is not None: image.fill(0)
        if ref_image is not None: ref_image.fill(0)
        await file.close()
        if reference is not None: await reference.close()


_product_search_slots = asyncio.Semaphore(1)

@app.post('/api/products/search-label', dependencies=[Depends(authorized)])
async def product_search_label(file: UploadFile = File(...)):
    image=None
    try:
        async with _product_search_slots:
            image=decode(await limited(file,5*1024*1024))
            from product_search import analyze_label
            return await run_in_threadpool(analyze_label,image)
    except ValueError as error:
        raise HTTPException(422,str(error))
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503,'PRODUCT_OCR_UNAVAILABLE')
    finally:
        if image is not None:image.fill(0)
        await file.close()

_package_slots=asyncio.Semaphore(2)
@app.post('/api/products/package-descriptor', dependencies=[Depends(authorized)])
async def package_descriptor(file: UploadFile = File(...)):
    image=None
    try:
        async with _package_slots:
            image=decode(await limited(file,5*1024*1024))
            from package_search import describe_package
            return await run_in_threadpool(describe_package,image)
    except ValueError as error:
        raise HTTPException(422,str(error))
    finally:
        if image is not None:image.fill(0)
        await file.close()
