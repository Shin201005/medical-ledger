import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from identity_fields import parse_identity


def test_fields_and_duplicate_code():
    result = parse_identity(['Họ và tên: NGUYỄN VĂN AN', 'Ngày sinh: 02/03/2001', 'Mã số: 0000000001', '0000000001'])
    assert result == {'identity_code': '0000000001', 'full_name': 'NGUYỄN VĂN AN', 'birth_date': '2001-03-02'}


def test_ambiguous_invalid_and_spaced_codes():
    assert parse_identity(['0000000001', '0000000002'])['identity_code'] is None
    assert parse_identity(['Ngày sinh: 31/02/2001'])['birth_date'] is None
    assert parse_identity(['HS 1234567890123'])['identity_code'] == 'HS1234567890123'
    assert parse_identity(['012345678901'])['identity_code'] == '012345678901'
    assert parse_identity(['12345678901234567890'])['identity_code'] is None


def test_damaged_legacy_prefix_cannot_become_cccd():
    assert parse_identity(['Mã số: DN 01 012 345 6789'])['identity_code'] is None
    assert parse_identity(['DN 4 01 012 345 6789'])['identity_code'] == 'DN4010123456789'
    assert parse_identity(['DN40101234567890'])['identity_code'] is None
    assert parse_identity(['12345678901234567890'])['identity_code'] is None
    assert parse_identity(['12345', '67890'])['identity_code'] is None


def detection(text, x, y=0, confidence=.99):
    return ([[x,y],[x+45,y],[x+45,y+20],[x,y+20]],text,confidence)


def test_geometry_reassembles_shuffled_card_cells_and_name():
    from identity_fields import parse_ocr_detections
    cells=[detection(t,i*60) for i,t in enumerate(['Mã số:', 'DN','4','01','012','345','6789'])]
    cells += [detection('Họ và tên:',0,40),detection('Nguyễn Minh Khoa',180,40),detection('Ngày sinh:',0,80),detection('15/08/2002',180,80)]
    assert parse_ocr_detections(list(reversed(cells))) == {'identity_code':'DN4010123456789','full_name':'Nguyễn Minh Khoa','birth_date':'2002-08-15'}


def test_weak_cell_rejects_whole_code_without_lowering_threshold():
    from identity_fields import parse_ocr_detections
    cells=[detection(t,i*60,confidence=.65 if t=='4' else .99) for i,t in enumerate(['DN','4','01','012','345','6789'])]
    assert parse_ocr_detections(cells)['identity_code'] is None
    # Chữ số đọc sai nhưng độ tin cậy cao không được thay bằng dữ liệu đã đăng ký.
    cells=[detection(t,i*60) for i,t in enumerate(['DN','5','01','012','345','6789'])]
    assert parse_ocr_detections(cells)['identity_code']=='DN5010123456789'


def test_ambiguous_boxes_stay_unreadable():
    from identity_fields import parse_ocr_detections
    assert parse_ocr_detections([detection('0000000001',0),detection('0000000002',0,40)])['identity_code'] is None
    assert parse_ocr_detections([(None,'0000000001',.99)])['identity_code'] is None


def test_weak_label_does_not_discard_strong_code_or_name():
    from identity_fields import parse_ocr_detections
    cells = [detection('Mã số:',0,confidence=.3),detection('DN4010123456789',100),
             detection('Họ và tên:',0,40,confidence=.3),detection('Nguyễn Minh Khoa',180,40)]
    result=parse_ocr_detections(cells)
    assert result['identity_code']=='DN4010123456789'
    assert result['full_name']=='Nguyễn Minh Khoa'
    # Tiền tố/chữ số yếu vẫn là dữ liệu, không phải nhãn có thể bỏ qua.
    assert parse_ocr_detections([detection('DN',0,confidence=.3),detection('4010123456789',100)])['identity_code'] is None
    assert parse_ocr_detections([detection('Mã số: DN4010123456789',0,confidence=.3)])['identity_code'] is None


def test_multiple_processing_passes_do_not_resolve_conflicting_digits():
    from identity_fields import merge_field_passes
    a={'identity_code':'DN4010123456789','full_name':None,'birth_date':None}
    b={'identity_code':None,'full_name':'Nguyễn Minh Khoa','birth_date':'2002-08-15'}
    result=merge_field_passes([a,b]);assert result['identity_code']==a['identity_code'];assert result['full_name']==b['full_name']
    assert merge_field_passes([a,{**b,'identity_code':'DN5010123456789'}])['identity_code'] is None


def test_right_side_weak_field_and_watermark_do_not_corrupt_name_or_birth_date():
    from identity_fields import parse_ocr_detections
    cells = [
        ([[581, 519], [1101, 519], [1101, 583], [581, 583]], 'Họ và tên: TRẦN THỊ DEMO', 0.70),
        ([[1340, 495], [1460, 495], [1460, 610], [1340, 610]], 'GIÁ', 0.85),
        ([[582, 587], [948, 587], [948, 644], [582, 644]], 'Ngày sinh: 20/05/2001', 0.77),
        ([[1085, 589], [1297, 589], [1297, 631], [1085, 631]], 'Giới tính: Nữ', 0.60),
        ([[1287, 573], [1395, 573], [1395, 659], [1287, 659]], 'c6', 0.10),
    ]
    result = parse_ocr_detections(cells)
    assert result['full_name'] == 'TRẦN THỊ DEMO'
    assert result['birth_date'] == '2001-05-20'
