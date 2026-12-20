import io
import re
import subprocess

from fastapi import HTTPException
from PIL import Image, ImageEnhance, ImageOps


def extract_text_from_image(image_bytes: bytes, *, reduced: bool = False) -> str:
    # Pipe pixels directly. File-based OCR wrappers spool sensitive scans to disk.
    with Image.open(io.BytesIO(image_bytes)) as image:
        image.thumbnail((2000, 2000))
        if reduced:
            image = image.resize((max(1, image.width * 5 // 8), max(1, image.height * 5 // 8)))
        gray = ImageEnhance.Contrast(ImageOps.exif_transpose(image).convert("L")).enhance(2.0)
        pixels = io.BytesIO()
        gray.save(pixels, format="PNG")
    try:
        result = subprocess.run(["tesseract", "stdin", "stdout", "-l", "eng", "--psm", "11"],
                                input=pixels.getvalue(), capture_output=True, check=True, timeout=15)
    except (OSError, subprocess.SubprocessError) as exc:
        raise HTTPException(503, "Document verification unavailable. Please retry later.") from exc
    return result.stdout.decode("utf-8", errors="replace")


def verify_id_card_name(image_bytes: bytes, full_name: str, roll_number: str,
                        student_id: str, year: str, year_back: bool = False) -> tuple[bool, str]:
    text = extract_text_from_image(image_bytes).casefold()
    words = set(re.findall(r"[a-z]+|[0-9]+", text))
    name = re.findall(r"[a-z]+", full_name.casefold())
    if not ("ipec" in words or {"inderprastha", "engineering", "college"} <= words):
        return False, "Upload an official IPEC ID or receipt showing the college name."
    if not name or not set(name) <= words or not re.fullmatch(r"[a-zA-Z .'-]+", full_name):
        return False, "Use the full name printed on your ID and a clear document photo."
    if not {student_id, roll_number} <= words:
        return False, "Show the full enrollment number and email student ID on your document."
    if len(roll_number) <= 7 or year_back:
        terms = {"1st Year": "1st|first|1", "2nd Year": "2nd|second|2",
                 "3rd Year": "3rd|third|3", "4th Year": "4th|fourth|4"}.get(year)
        # Tesseract can read "4th" as "Ath". Require a fresh numeric match at a second scale.
        if re.search(r"\bath\s*year\b", text):
            text = extract_text_from_image(image_bytes, reduced=True).casefold()
        if not terms or not re.search(rf"\b(?:(?:{terms})\s*year|year\s*[:\-]?\s*(?:{terms}))\b", text):
            return False, "Show your academic year on your receipt or provide your university roll number."
    return True, "Enrollment matched."
