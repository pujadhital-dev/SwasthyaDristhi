"""
Text extraction for uploaded documents (English + Nepali).

    extract_text(path, file_type) -> OcrResult(text, method, pages)

    text files   read as UTF-8
    PDFs         each page's own text layer when it has one (exact and fast);
                 pages without one (scans) are rendered at 300 dpi and OCR'd
    images       cleaned up with OpenCV (see preprocess), then OCR'd with Tesseract

Nothing here touches the database; processing.py stores the result.
"""
import logging
import re
import unicodedata
from dataclasses import dataclass

from django.conf import settings

logger = logging.getLogger(__name__)

RENDER_DPI = 300
# A PDF page whose text layer has fewer characters than this is treated as a scan.
MIN_TEXT_LAYER_CHARS = 30
# Images narrower than this are upscaled: Tesseract reads best at roughly 30 px letter height.
MIN_OCR_WIDTH = 1800
MAX_TEXT_CHARS = 200_000


class OcrError(Exception):
    """A problem the user can be told about; the message is shown in the app."""


@dataclass
class OcrResult:
    text: str
    method: str  # "text" | "pdf_text" | "ocr" | "pdf_text+ocr"
    pages: int = 1


# --- Tesseract ------------------------------------------------------------------


def _tesseract():
    try:
        import pytesseract
    except ImportError as exc:  # pragma: no cover - the requirement is installed
        raise OcrError("OCR is not available on the server.") from exc
    if settings.TESSERACT_CMD:
        pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_CMD
    return pytesseract


def ocr_languages():
    """
    The configured languages (e.g. "eng+nep") that are actually installed.
    A missing Nepali pack falls back to English with a warning instead of failing every upload.
    """
    pytesseract = _tesseract()
    try:
        installed = set(pytesseract.get_languages(config=""))
    except pytesseract.TesseractNotFoundError as exc:
        raise OcrError("The OCR engine (Tesseract) is not installed on the server.") from exc
    wanted = [lang for lang in settings.OCR_LANGUAGES.split("+") if lang]
    usable = [lang for lang in wanted if lang in installed]
    missing = [lang for lang in wanted if lang not in installed]
    if missing:
        logger.warning("Tesseract language pack(s) not installed: %s", ", ".join(missing))
    if not usable:
        raise OcrError("No OCR language pack is installed on the server.")
    return "+".join(usable)


def ocr_image(image, languages):
    """OCR one PIL image after cleaning it up."""
    pytesseract = _tesseract()
    cleaned = preprocess(image)
    # --oem 1: LSTM engine. --psm (OCR_PSM, default 6): read the page as one block, row by row.
    # Lab reports are tables; mode 6 keeps "test  value  unit" on one line, while the automatic
    # layout (3) split columns apart and lost units like "%" in testing.
    config = f"--oem 1 --psm {settings.OCR_PSM} -c preserve_interword_spaces=1"
    try:
        return pytesseract.image_to_string(cleaned, lang=languages, config=config, timeout=120)
    except RuntimeError as exc:  # pytesseract raises RuntimeError on timeout
        raise OcrError("Reading this page took too long.") from exc


# --- Image clean-up ---------------------------------------------------------------


def preprocess(image):
    """
    Phone photos of reports have shadows, noise, low resolution and a slight tilt.
    Steps: grayscale -> upscale small images -> remove uneven lighting -> light denoise
    -> black/white (Otsu) -> straighten small tilts. Returns a PIL image.
    """
    import cv2
    import numpy as np
    from PIL import Image

    gray = cv2.cvtColor(np.array(image.convert("RGB")), cv2.COLOR_RGB2GRAY)

    h, w = gray.shape
    if w < MIN_OCR_WIDTH:
        scale = MIN_OCR_WIDTH / w
        gray = cv2.resize(gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)

    # Divide by a heavily blurred copy (the "background"): flattens shadows and uneven light.
    background = cv2.medianBlur(gray, 41)
    flat = cv2.divide(gray, background, scale=255)
    flat = cv2.fastNlMeansDenoising(flat, h=10)
    _, bw = cv2.threshold(flat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    return Image.fromarray(deskew(bw))


def deskew(bw):
    """Rotate a black-on-white image so text lines are horizontal. Only small tilts (0.5°–15°) are fixed."""
    import cv2
    import numpy as np

    ink = np.column_stack(np.where(bw < 128))
    if len(ink) < 500:
        return bw
    angle = cv2.minAreaRect(ink[:, ::-1].astype(np.float32))[-1]
    # minAreaRect reports angles in (0, 90]; map to the smallest rotation either way.
    if angle > 45:
        angle -= 90
    if not 0.5 <= abs(angle) <= 15:
        return bw
    h, w = bw.shape
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(bw, matrix, (w, h), flags=cv2.INTER_CUBIC, borderValue=255)


# --- Per file type ----------------------------------------------------------------


def _read_text_file(path):
    with open(path, "rb") as fh:
        return OcrResult(fh.read().decode("utf-8", errors="replace"), "text")


def _read_image(path):
    from PIL import Image, ImageOps, UnidentifiedImageError

    try:
        with Image.open(path) as img:
            img = ImageOps.exif_transpose(img)  # phone photos store rotation in EXIF
            img.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise OcrError("The image could not be opened.") from exc
    return OcrResult(ocr_image(img, ocr_languages()), "ocr")


def _open_pdf(path):
    import pdfplumber

    try:
        pdf = pdfplumber.open(path)
        pages = pdf.pages  # parses the page tree: fails here for broken files
    except Exception as exc:  # pdfminer / pypdfium raise many different types for broken files
        raise OcrError("The PDF could not be opened. It may be damaged or password-protected.") from exc
    if not pages:
        pdf.close()
        raise OcrError("The PDF has no pages.")
    return pdf


def _read_pdf(path):
    parts, used_layer, used_ocr = [], False, False
    languages = None
    with _open_pdf(path) as pdf:
        pages = len(pdf.pages)
        for number, page in enumerate(pdf.pages, start=1):
            layer = (page.extract_text() or "").strip()
            if len(layer) >= MIN_TEXT_LAYER_CHARS:
                parts.append(layer)
                used_layer = True
            elif number <= settings.OCR_MAX_PAGES:
                languages = languages or ocr_languages()
                image = page.to_image(resolution=RENDER_DPI).original
                parts.append(ocr_image(image, languages))
                used_ocr = True
            else:
                parts.append(f"[Page {number} not read: only the first {settings.OCR_MAX_PAGES} scanned pages are read]")
    method = "pdf_text+ocr" if used_layer and used_ocr else "ocr" if used_ocr else "pdf_text"
    return OcrResult("\n\n".join(p.strip() for p in parts), method, pages)


READERS = {"text": _read_text_file, "image": _read_image, "pdf": _read_pdf}


def clean_text(text):
    """Normalise Unicode (Devanagari has several encodings of the same letter), trim spaces, drop blank runs."""
    text = unicodedata.normalize("NFC", text).replace("\x0c", "\n")  # \x0c = Tesseract page break
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
    return text[:MAX_TEXT_CHARS]


def extract_text(path, file_type):
    """Text of a stored document. Raises OcrError with a user-facing message when it cannot be read."""
    reader = READERS.get(file_type)
    if reader is None:
        raise OcrError("This file type cannot be read.")
    result = reader(path)
    result.text = clean_text(result.text)
    return result
