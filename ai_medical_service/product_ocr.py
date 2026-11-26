"""Read product labels with the existing EasyOCR reader; never infer dosage."""
import math

def format_lines(lines):
    accepted = []
    for _, text, confidence in lines:
        if isinstance(text, str) and math.isfinite(float(confidence)) and float(confidence) >= 0.5:
            cleaned = text.strip()
            if cleaned:
                accepted.append(cleaned[:500])
        if len(accepted) >= 100:
            break
    return {'text': '\n'.join(accepted)[:10000], 'suggestedName': accepted[0][:200] if accepted else '',
            'notice': 'OCR suggestion only. Review all fields before saving.'}

def recognize(image):
    from identity import reader
    from imaging import card_pipeline
    return format_lines(reader().readtext(card_pipeline(image), detail=1))
