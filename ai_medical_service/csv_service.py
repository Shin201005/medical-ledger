import io
import re
import pandas as pd

REQUIRED = ['owner_id', 'title', 'icd10', 'file_name', 'insurance_id']

def clean_csv(data: bytes):
    if len(data) > 5 * 1024 * 1024:
        raise ValueError('CSV_TOO_LARGE')
    frame = pd.read_csv(io.BytesIO(data), dtype=str, keep_default_na=False)
    if not set(REQUIRED).issubset(frame.columns):
        raise ValueError('MISSING_COLUMNS')
    if len(frame) > 1000:
        raise ValueError('TOO_MANY_ROWS')
    good, rejected, seen = [], [], set()
    for index, original in frame.iterrows():
        row = {k: str(original[k]).strip() for k in REQUIRED}
        row['icd10'] = row['icd10'].upper().replace(' ', '')
        row['insurance_id'] = row['insurance_id'].upper().replace(' ', '')
        reason = None
        if any(not v for v in row.values()): reason = 'MISSING_DATA'
        elif not re.fullmatch(r'[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}', row['owner_id']): reason = 'INVALID_OWNER'
        elif not re.fullmatch(r'[A-Z]\d{2}(?:\.\d{1,4})?', row['icd10']): reason = 'INVALID_ICD10'
        elif not re.fullmatch(r'(?:\d{10}|\d{12}|[A-Z]{2}\d{13})', row['insurance_id']): reason = 'INVALID_INSURANCE'
        elif '/' in row['file_name'] or '\\' in row['file_name'] or row['file_name'] in ('.', '..'): reason = 'INVALID_FILE_NAME'
        key = tuple(row.values())
        if key in seen: reason = 'DUPLICATE'
        if reason: rejected.append({'line': int(index)+2, 'reason': reason})
        else: good.append(row); seen.add(key)
    return {'accepted': good, 'rejected': rejected, 'total': len(frame)}
