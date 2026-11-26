"""Authenticated batch staging: calls the same encryption/IPFS API as the UI.
Does not possess encryption keys or sign chain transactions. Never logs PHI.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import requests

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('csv', type=Path)
    parser.add_argument('directory', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    base = os.environ.get('API_URL', 'http://localhost:3000')
    origin = os.environ.get('APP_ORIGIN', 'http://localhost:5173')
    session = requests.Session()
    csrf = session.get(base+'/api/v1/auth/csrf', timeout=30)
    csrf.raise_for_status()
    headers = {'Origin': origin, 'X-CSRF-Token': csrf.json()['data']['csrfToken']}
    login = session.post(base+'/api/v1/auth/login', json={'email': os.environ['BATCH_EMAIL'], 'password': os.environ['BATCH_PASSWORD']}, headers=headers, timeout=30)
    login.raise_for_status()
    headers['X-CSRF-Token'] = login.json()['data']['csrfToken']
    with args.csv.open('rb') as source:
        cleaned = session.post(base+'/api/v1/laboratories/clean-csv', files={'file': source}, headers=headers, timeout=60)
    cleaned.raise_for_status()
    output = {'prepared': [], 'rejected': cleaned.json()['data']['rejected'], 'failed': []}
    root = args.directory.resolve()
    for index, row in enumerate(cleaned.json()['data']['accepted']):
        file = (root/row['file_name']).resolve()
        if not file.is_relative_to(root) or not file.is_file():
            output['failed'].append({'index': index, 'reason': 'FILE_MISSING_OR_OUTSIDE_DIRECTORY'})
            continue
        content = file.read_bytes()
        key = hashlib.sha256(json.dumps(row, sort_keys=True).encode()+content).hexdigest()
        data = {k: row[k] for k in ('title', 'icd10')}
        data['ownerId'] = row['owner_id']
        data['insuranceId'] = row['insurance_id']
        r = session.post(base+'/api/v1/records', data=data, files={'file': (file.name, content)}, headers={**headers, 'Idempotency-Key': key}, timeout=90)
        if not r.ok:
            output['failed'].append({'index': index, 'status': r.status_code})
            continue
        record_id = r.json()['data']['id']
        op = session.post(base+'/api/v1/blockchain/operations', json={'kind':'ISSUE','recordId':record_id}, headers=headers, timeout=30)
        if not op.ok:
            output['failed'].append({'index': index, 'reason':'PREPARE_FAILED','recordId':record_id})
            continue
        output['prepared'].append(op.json()['data'])
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f"Prepared: {len(output['prepared'])}; rejected: {len(output['rejected'])}; failed: {len(output['failed'])}")

if __name__ == '__main__': main()
