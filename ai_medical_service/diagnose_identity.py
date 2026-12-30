"""Công cụ chẩn đoán cục bộ tùy chọn. Không gọi API, không so khớp mặt, không ghi DB hay tự duyệt."""
import argparse
import json
import os
from pathlib import Path
from imaging import decode, card_pipeline
from identity import reader, OCR_PIPELINE_VERSION
from identity_fields import parse_ocr_detections, merge_field_passes


def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('image',type=Path)
    parser.add_argument('--expected-code')
    parser.add_argument('--show-text',action='store_true',help='Print recognized text; use synthetic cards only when sharing output.')
    args=parser.parse_args()
    image=None;processed=None
    def mask(value):
        return (value[:2]+'…'+value[-4:]) if value else None
    try:
        image=decode(args.image.read_bytes())
        engine=reader()
        reports=[];passes=[]
        for name,frame in [('original',image),('threshold',None)]:
            if frame is None:
                processed=card_pipeline(image);frame=processed
            detections=engine.readtext(frame,detail=1)
            fields=parse_ocr_detections(detections);passes.append(fields)
            report={'pass':name,'boxes':len(detections),'weak_boxes':sum(float(conf)<.7 for _,_,conf in detections),
                    'identity_code':fields['identity_code'] if args.show_text else mask(fields['identity_code']),
                    'name_readable':bool(fields['full_name']),'birth_date_readable':bool(fields['birth_date'])}
            if args.expected_code:report['matches_expected']=fields['identity_code']==args.expected_code
            if args.show_text:
                report['fields']=fields
                report['detections']=[{'text':text,'confidence':round(float(conf),4),'bbox':[[round(float(v),1) for v in p] for p in box]} for box,text,conf in detections[:100]]
            reports.append(report)
        # Phản ánh đúng luồng chạy thật: chỉ dùng lượt dự phòng khi ảnh gốc thiếu trường.
        runtime=passes[0] if all(passes[0].values()) else merge_field_passes(passes)
        result={'pipeline':OCR_PIPELINE_VERSION,'model_files':len(list(Path(os.getenv('OCR_MODEL_DIR','/models')).glob('*.pth'))),
                'passes':reports,'runtime_identity_code':runtime['identity_code'] if args.show_text else mask(runtime['identity_code']),
                'runtime_name_readable':bool(runtime['full_name']),'runtime_birth_date_readable':bool(runtime['birth_date'])}
        if args.expected_code:result['runtime_matches_expected']=runtime['identity_code']==args.expected_code
        print(json.dumps(result,ensure_ascii=False,indent=2))
    finally:
        if processed is not None:processed.fill(0)
        if image is not None:image.fill(0)

if __name__=='__main__':run()
