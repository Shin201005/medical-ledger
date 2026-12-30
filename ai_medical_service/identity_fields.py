"""Phân tích OCR thận trọng. Không tự sửa chữ số hay thay thế bằng mã đã đăng ký."""
import math
import re
import unicodedata
from datetime import datetime


def unaccent(value):
    return ''.join(c for c in unicodedata.normalize('NFD', value.upper()) if unicodedata.category(c) != 'Mn').replace('Đ', 'D')


def codes_in_line(line):
    text = line.upper()
    # Không để tiền tố BHYT cũ bị hỏng biến phần đuôi số thành mã CCCD.
    prefixed = re.findall(r'(?<![A-Z0-9])[A-Z]{2}[ \t-]*\d(?:[ \t-]*\d)*(?![A-Z0-9])', text)
    if prefixed:
        return [re.sub(r'[ \t-]', '', code) for code in prefixed
                if re.fullmatch(r'[A-Z]{2}\d{13}', re.sub(r'[ \t-]', '', code))]
    # Chỉ đọc trong cùng hàng hình học, không nối các trường không liên quan trên thẻ.
    return [re.sub(r'[ \t-]', '', code) for code in re.findall(
        r'(?<![A-Z0-9])(?:\d(?:[ \t-]*\d){11}|\d(?:[ \t-]*\d){9})(?![A-Z0-9]|[ \t-]*\d)', text)]


LABEL_RE = re.compile(
    r'(?:MA\s*SO|SO\s*(?:BHYT|CCCD|CMND)|HO\s*VA\s*TEN|HO\s*TEN|FULL\s+NAME|NGAY\s*SINH|DATE\s+OF\s+BIRTH|DOB)\s*[:：;.,]?'
)
NAME_LABEL_RE = re.compile(r'(?:HO\s*VA\s*TEN|HO\s*TEN|FULL\s+NAME)\s*[:：;.,]?\s*')
TRAILING_FIELD_RE = re.compile(r'\s+(?:GIOI\s*TINH|SEX|GENDER|QUOC\s*TICH|NGAY\s*SINH|DATE\s+OF\s+BIRTH|DOB)\b.*$')


def _extract_names_and_dates(lines):
    names, dates = [], []
    for index, raw_line in enumerate(lines):
        line = unicodedata.normalize('NFC', raw_line)
        normalized = unaccent(line)
        label = NAME_LABEL_RE.search(normalized)
        if label:
            tail = TRAILING_FIELD_RE.sub('', normalized[label.end():])
            name = line[label.end():label.end() + len(tail)].strip(' :：;.,')
            if not name and index + 1 < len(lines):
                next_line = unicodedata.normalize('NFC', lines[index + 1])
                next_norm = unaccent(next_line)
                next_tail = TRAILING_FIELD_RE.sub('', next_norm)
                name = next_line[:len(next_tail)].strip(' :：;.,')
            if 2 <= len(name.split()) <= 10 and not re.search(r'\d|:', name):
                names.append(name)
        if re.search(r'NGAY.*SINH|DATE OF BIRTH|\bDOB\b', normalized):
            candidate = line + (' ' + lines[index + 1] if index + 1 < len(lines) else '')
            match = re.search(r'(?<!\d)(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?!\d)', candidate)
            if match:
                try:
                    date = datetime.strptime('/'.join(match.groups()), '%d/%m/%Y').date()
                    if 1900 <= date.year <= datetime.now().year:
                        dates.append(date.isoformat())
                except ValueError:
                    pass
    return list(dict.fromkeys(names)), list(dict.fromkeys(dates))


def parse_identity(lines):
    codes = list(dict.fromkeys(code for line in lines for code in codes_in_line(line)))
    names, dates = _extract_names_and_dates(lines)
    return {'identity_code': codes[0] if len(codes) == 1 else None,
            'full_name': names[0] if len(names) == 1 else None,
            'birth_date': dates[0] if len(dates) == 1 else None}


def _row_field_chunks(ordered, minimum_confidence):
    """Gom các cụm token có độ tin cậy cao liên tiếp trên cùng hàng để tách họ tên/ngày sinh.

    Token yếu không liên quan ở bên phải (ví dụ 'Giới tính' bị watermark đè qua)
    đóng vai trò rào chắn thay vì xóa bỏ 'Ngày sinh' đáng tin cậy bên trái,
    và khoảng trống ngang lớn sau giá trị đã bắt được sẽ tách riêng watermark bên phải.
    """
    chunks = []
    current = []
    has_label = False
    has_value = False
    for token in ordered:
        x0, x1, _, h, text, conf = token
        norm = unaccent(text)
        is_label = 0 <= conf <= 1 and bool(LABEL_RE.fullmatch(norm))
        is_strong = minimum_confidence <= conf <= 1
        if not (is_strong or is_label):
            if current:
                chunks.append(' '.join(t[4] for t in current))
                current = []
                has_label = False
                has_value = False
            continue
        if current:
            prev = current[-1]
            gap = x0 - prev[1]
            base_h = min(prev[3], h)
            tall_mismatch = max(prev[3], h) > 1.6 * base_h
            if has_label and has_value and (gap > 1.8 * base_h or tall_mismatch):
                chunks.append(' '.join(t[4] for t in current))
                current = []
                has_label = False
                has_value = False
        current.append(token)
        if is_label or NAME_LABEL_RE.search(norm) or re.search(r'NGAY.*SINH|DATE OF BIRTH|\bDOB\b', norm):
            has_label = True
            # Một hộp OCR đơn có thể đã chứa cả nhãn và giá trị (ví dụ "Họ và tên: TRẦN THỊ DEMO").
            label_match = NAME_LABEL_RE.search(norm)
            if label_match and norm[label_match.end():].strip():
                has_value = True
            elif re.search(r'\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}', norm):
                has_value = True
        elif has_label:
            has_value = True
    if current:
        chunks.append(' '.join(t[4] for t in current))
    return chunks


def parse_ocr_detections(detections, minimum_confidence=0.7):
    """Gom các hộp theo hàng trước khi kiểm tra độ tin cậy; chỉ nhãn trường đã biết mới được phép yếu.

    Không bỏ chữ số yếu rồi nối các ô lân cận thành mã định danh khác.
    Cần tọa độ hộp để sắp thứ tự; không tự đoán khi thiếu hoặc sai hình học.
    """
    tokens = []
    for box, text, confidence in detections:
        try:
            xs, ys = [float(p[0]) for p in box], [float(p[1]) for p in box]
            values = xs + ys + [float(confidence)]
            if len(xs) != 4 or not all(math.isfinite(v) for v in values):
                continue
            height = max(ys) - min(ys)
            if height <= 0 or max(xs) <= min(xs) or not isinstance(text, str) or not text.strip():
                continue
            tokens.append((min(xs), max(xs), (min(ys)+max(ys))/2, height, text.strip(), float(confidence)))
        except (TypeError, ValueError, IndexError):
            continue
    rows = []
    for token in sorted(tokens, key=lambda t: (t[2], t[0])):
        candidates = [row for row in rows if abs(token[2]-row[0][2]) <= 0.45*min(token[3], row[0][3])]
        if candidates:
            min(candidates, key=lambda row: abs(token[2]-row[0][2])).append(token)
        else:
            rows.append([token])
    code_lines = []
    field_lines = []
    for row in rows:
        ordered = sorted(row, key=lambda t: t[0])
        if all((minimum_confidence <= t[5] <= 1) or
               (0 <= t[5] <= 1 and LABEL_RE.fullmatch(unaccent(t[4]))) for t in ordered):
            code_lines.append(' '.join(t[4] for t in ordered))
        else:
            # Rào chắn ngăn hàng mã bị hỏng ghép nhầm với hàng khác.
            code_lines.append('')
        chunks = _row_field_chunks(ordered, minimum_confidence)
        if chunks:
            field_lines.extend(chunks)
            if len(chunks) > 1 or not all(
                (minimum_confidence <= t[5] <= 1) or
                (0 <= t[5] <= 1 and LABEL_RE.fullmatch(unaccent(t[4])))
                for t in ordered
            ):
                field_lines.append('')
        else:
            field_lines.append('')
    codes = list(dict.fromkeys(code for line in code_lines for code in codes_in_line(line)))
    names, dates = _extract_names_and_dates(field_lines)
    return {'identity_code': codes[0] if len(codes) == 1 else None,
            'full_name': names[0] if len(names) == 1 else None,
            'birth_date': dates[0] if len(dates) == 1 else None}


def merge_field_passes(passes):
    """Cùng một ảnh qua nhiều lượt tiền xử lý. Nếu các lượt đọc xung đột thì coi là chưa đọc được."""
    result = {}
    for key in ('identity_code', 'full_name', 'birth_date'):
        values = list(dict.fromkeys(p[key] for p in passes if p.get(key)))
        if key == 'full_name':
            normalized = {re.sub(r'\s+', ' ', unaccent(value)).strip() for value in values}
            result[key] = values[0] if len(normalized) == 1 else None
        else:
            result[key] = values[0] if len(values) == 1 else None
    return result
