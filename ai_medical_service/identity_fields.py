"""Conservative OCR parsing. Never repair digits or substitute registered identity."""
import math
import re
import unicodedata
from datetime import datetime


def unaccent(value):
    return ''.join(c for c in unicodedata.normalize('NFD', value.upper()) if unicodedata.category(c) != 'Mn').replace('Đ', 'D')


def codes_in_line(line):
    text = line.upper()
    # A damaged legacy BHYT prefix must not turn its numeric suffix into a CCCD.
    prefixed = re.findall(r'(?<![A-Z0-9])[A-Z]{2}[ \t-]*\d(?:[ \t-]*\d)*(?![A-Z0-9])', text)
    if prefixed:
        return [re.sub(r'[ \t-]', '', code) for code in prefixed
                if re.fullmatch(r'[A-Z]{2}\d{13}', re.sub(r'[ \t-]', '', code))]
    # Read within a geometric row, not by joining all unrelated fields on the card.
    return [re.sub(r'[ \t-]', '', code) for code in re.findall(
        r'(?<![A-Z0-9])(?:\d(?:[ \t-]*\d){11}|\d(?:[ \t-]*\d){9})(?![A-Z0-9]|[ \t-]*\d)', text)]


def parse_identity(lines):
    codes = list(dict.fromkeys(code for line in lines for code in codes_in_line(line)))
    names, dates = [], []
    for index, line in enumerate(lines):
        normalized = unaccent(line)
        label = re.search(r'(?:HO\s*VA\s*TEN|HO\s*TEN|FULL\s+NAME)\s*[:：]?\s*', normalized)
        if label:
            name = line[label.end():].strip(' :：')
            if not name and index + 1 < len(lines):
                name = lines[index + 1].strip()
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
    names, dates = list(dict.fromkeys(names)), list(dict.fromkeys(dates))
    return {'identity_code': codes[0] if len(codes) == 1 else None,
            'full_name': names[0] if len(names) == 1 else None,
            'birth_date': dates[0] if len(dates) == 1 else None}


def parse_ocr_detections(detections, minimum_confidence=0.7):
    """Group boxes before confidence checks; only known field labels may be weak.

    Never remove a weak digit and concatenate its neighbours into a different ID.
    Bbox is needed for ordering. Missing/invalid geometry is not guessed.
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
            tokens.append((min(xs), (min(ys)+max(ys))/2, height, text.strip(), float(confidence)))
        except (TypeError, ValueError, IndexError):
            continue
    rows = []
    for token in sorted(tokens, key=lambda t: (t[1], t[0])):
        candidates = [row for row in rows if abs(token[1]-row[0][1]) <= 0.45*min(token[2], row[0][2])]
        if candidates:
            min(candidates, key=lambda row: abs(token[1]-row[0][1])).append(token)
        else:
            rows.append([token])
    lines = []
    for row in rows:
        ordered = sorted(row, key=lambda t: t[0])
        if all((minimum_confidence <= t[4] <= 1) or
               (0 <= t[4] <= 1 and re.fullmatch(
                   r'(?:MA\s*SO|SO\s*(?:BHYT|CCCD|CMND)|HO\s*VA\s*TEN|HO\s*TEN|FULL\s+NAME|NGAY\s*SINH|DATE\s+OF\s+BIRTH|DOB)\s*[:：]?',
                   unaccent(t[3]))) for t in ordered):
            lines.append(' '.join(t[3] for t in ordered))
        else:
            # Barrier prevents a name/date label borrowing a value across a weak row.
            lines.append('')
    return parse_identity(lines)


def merge_field_passes(passes):
    """Same image, alternative processing. Conflicting readings stay unreadable."""
    result = {}
    for key in ('identity_code', 'full_name', 'birth_date'):
        values = list(dict.fromkeys(p[key] for p in passes if p.get(key)))
        if key == 'full_name':
            normalized = {re.sub(r'\s+', ' ', unaccent(value)).strip() for value in values}
            result[key] = values[0] if len(normalized) == 1 else None
        else:
            result[key] = values[0] if len(values) == 1 else None
    return result
