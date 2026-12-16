"""
Text extraction for uploaded documents (English).

    extract_text(path, file_type) -> OcrResult(text, method, pages)

    text files   read as UTF-8
    PDFs         each page's own text layer when it has one (exact and fast);
                 pages without one (scans) are rendered at 300 dpi and OCR'd
    images       OCR'd

Two OCR engines, chosen by settings.OCR_ENGINE:
    "paddle"     PaddleOCR (default). Deep-learning text detection + recognition; reads
                 handwriting as well as print. Gets the photo as it is: no binarising.
    "tesseract"  Tesseract, after OpenCV clean-up (see preprocess). Good on clean print,
                 poor on handwriting. Kept as a lighter fallback.

OCR'd text comes with a confidence (0-100, the engine's own score, weighted by text length).
Low confidence usually means a poor photo: the app warns the reader.

Nothing here touches the database; processing.py stores the result.
"""
import logging
import os
import re
import statistics
import threading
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
# Words Tesseract is less sure of than this are dropped: in testing these were logos,
# sideways margin text and specks, not real content.
MIN_WORD_CONFIDENCE = 30
# Lines PaddleOCR is less sure of than this (0-1) are dropped: logo text and specks.
MIN_LINE_CONFIDENCE = 0.5


class OcrError(Exception):
    """A problem the user can be told about; the message is shown in the app."""


@dataclass
class OcrResult:
    text: str
    method: str  # "text" | "pdf_text" | "ocr" | "pdf_text+ocr"
    pages: int = 1
    confidence: float | None = None  # 0-100 when OCR was used; None when the text was exact


@dataclass
class OcrPage:
    text: str
    confidence: float  # 0-100
    chars: int  # characters kept, to weight pages when averaging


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
    The configured languages (OCR_LANGUAGES, e.g. "eng") that are actually installed.
    If several are configured and one pack is missing, the others are used and a warning is logged,
    instead of failing every upload.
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


def _read_words(image, languages, psm):
    """Tesseract's word list: [(block, paragraph, line, text, confidence)]."""
    pytesseract = _tesseract()
    # --oem 1: LSTM engine. --psm: page layout mode (3 = automatic, 6 = one block read row by row).
    config = f"--oem 1 --psm {psm} -c preserve_interword_spaces=1"
    try:
        data = pytesseract.image_to_data(
            image, lang=languages, config=config, output_type=pytesseract.Output.DICT, timeout=120
        )
    except RuntimeError as exc:  # pytesseract raises RuntimeError on timeout
        raise OcrError("Reading this page took too long.") from exc
    words = []
    for block, par, line, text, conf in zip(
        data["block_num"], data["par_num"], data["line_num"], data["text"], data["conf"]
    ):
        conf = float(conf)
        if text.strip() and conf >= 0:  # conf -1 = layout boxes, not words
            words.append((block, par, line, text.strip(), conf))
    return words


def score_words(words):
    """Mean confidence weighted by word length (long words count more than stray marks). 0 if none."""
    total = sum(len(w[3]) for w in words)
    return sum(w[4] * len(w[3]) for w in words) / total if total else 0.0


def words_to_text(words):
    """
    Rebuild the text line by line, dropping words under MIN_WORD_CONFIDENCE and lines left
    with no letters or digits. Paragraphs are separated by a blank line.
    """
    lines, current, key, last_par = [], [], None, None
    for block, par, line, text, conf in words + [(None, None, None, "", 0)]:  # sentinel flushes
        if (block, par, line) != key:
            kept = " ".join(current)
            if any(ch.isalnum() for ch in kept):
                if last_par is not None and key[:2] != last_par:
                    lines.append("")
                lines.append(kept)
                last_par = key[:2]
            current, key = [], (block, par, line)
        if conf >= MIN_WORD_CONFIDENCE and text:
            current.append(text)
    return "\n".join(lines)


def tesseract_ocr_image(image, languages):
    """
    OCR one PIL image with Tesseract after cleaning it up. Every layout mode in OCR_PSM_MODES is tried and the
    one Tesseract is most confident about wins: automatic layout (3) suits real reports with
    headers and side text, row-by-row (6) suits plain tables.
    """
    cleaned = preprocess(image)
    best = None
    for psm in settings.OCR_PSM_MODES:
        words = _read_words(cleaned, languages, psm)
        score = score_words(words)
        if best is None or score > best[0]:
            best = (score, words)
    score, words = best
    text = words_to_text(words)
    return OcrPage(text=text, confidence=round(score, 1), chars=len(text))


# --- PaddleOCR ------------------------------------------------------------------

# One model per process, loaded on first use (takes a few seconds). The predictor is not
# thread-safe, so the worker threads take turns: one page at a time per process.
_paddle = None
_paddle_lock = threading.Lock()


@dataclass
class TextLine:
    """One line of text PaddleOCR found: its box (pixels) and its score (0-1)."""

    x1: float
    y1: float
    x2: float
    y2: float
    text: str
    score: float

    @property
    def height(self):
        return self.y2 - self.y1

    @property
    def middle(self):
        return (self.y1 + self.y2) / 2


def _paddle_engine():
    """The loaded PaddleOCR pipeline. Call with _paddle_lock held."""
    global _paddle
    if _paddle is not None:
        return _paddle
    # Skip PaddleX's slow "which model host is reachable" check on every start.
    os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")
    try:
        from paddleocr import PaddleOCR
    except ImportError as exc:
        raise OcrError("OCR is not available on the server.") from exc
    try:
        _paddle = PaddleOCR(
            text_detection_model_name=settings.OCR_PADDLE_DET_MODEL,
            text_recognition_model_name=settings.OCR_PADDLE_REC_MODEL,
            # Page rotation / unwarping / upside-down line models: off. EXIF rotation is fixed
            # before this, and they would add downloads and time to every page.
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
            # Detection runs on the image shrunk to at most this many pixels on its long side;
            # recognition still reads each line from the full-size image.
            text_det_limit_side_len=1600,
            text_det_limit_type="max",
            # Lower than the default (0.6) so faint handwritten lines are not missed.
            text_det_box_thresh=0.5,
            # oneDNN crashes on these models in paddlepaddle 3.3 ("ConvertPirAttribute2RuntimeAttribute").
            enable_mkldnn=False,
            cpu_threads=settings.OCR_CPU_THREADS,
        )
    except Exception as exc:  # model download / load problems come as many exception types
        logger.exception("Could not load the PaddleOCR models")
        raise OcrError("The OCR engine could not be started on the server.") from exc
    return _paddle


def _read_lines(image):
    """PaddleOCR's text lines for one PIL image."""
    import numpy as np

    bgr = np.array(image.convert("RGB"))[:, :, ::-1].copy()  # PaddleOCR expects OpenCV's BGR order
    with _paddle_lock:
        result = _paddle_engine().predict(bgr)[0]
    return [
        TextLine(float(x1), float(y1), float(x2), float(y2), text.strip(), float(score))
        for (x1, y1, x2, y2), text, score in zip(result["rec_boxes"], result["rec_texts"], result["rec_scores"])
    ]


def score_lines(lines):
    """Mean score (0-100) weighted by text length. 0 if none."""
    total = sum(len(line.text) for line in lines)
    return sum(line.score * 100 * len(line.text) for line in lines) / total if total else 0.0


def lines_to_text(lines):
    """
    Put PaddleOCR's boxes back in reading order. Boxes whose middles are within half a line
    height of each other are one row (e.g. "Name:" and "Jane Doe" in two columns), read left
    to right. A gap taller than a typical line between rows starts a new paragraph.
    """
    rows = []  # [first line of the row, [lines]]
    for line in sorted(lines, key=lambda l: l.middle):
        if rows and abs(line.middle - rows[-1][0].middle) < 0.5 * min(line.height, rows[-1][0].height):
            rows[-1][1].append(line)
        else:
            rows.append([line, [line]])
    if not rows:
        return ""
    typical = statistics.median(line.height for line in lines)
    out, previous_bottom = [], None
    for _, row in rows:
        row.sort(key=lambda l: l.x1)
        top = min(l.y1 for l in row)
        if previous_bottom is not None and top - previous_bottom > typical:
            out.append("")
        out.append(" ".join(l.text for l in row))
        previous_bottom = max(l.y2 for l in row)
    return "\n".join(out)


def paddle_ocr_image(image):
    """OCR one PIL image with PaddleOCR. Drops lines under MIN_LINE_CONFIDENCE and lines with no letters or digits."""
    lines = [
        line for line in _read_lines(image)
        if line.score >= MIN_LINE_CONFIDENCE and any(ch.isalnum() for ch in line.text)
    ]
    text = lines_to_text(lines)
    return OcrPage(text=text, confidence=round(score_lines(lines), 1), chars=len(text))


def ocr_image(image):
    """OCR one PIL image with the engine in settings.OCR_ENGINE."""
    if settings.OCR_ENGINE == "tesseract":
        return tesseract_ocr_image(image, ocr_languages())
    return paddle_ocr_image(image)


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
    """
    Rotate a black-on-white image so text lines are horizontal. Only tilts of 1°–15° are fixed:
    the measurement reads up to ~0.8° on text that is already straight.
    """
    import cv2
    import numpy as np

    ink = np.column_stack(np.where(bw < 128))
    if len(ink) < 500:
        return bw
    angle = cv2.minAreaRect(ink[:, ::-1].astype(np.float32))[-1]
    # minAreaRect reports angles in (0, 90]; map to the smallest rotation either way.
    if angle > 45:
        angle -= 90
    if not 1.0 <= abs(angle) <= 15:
        return bw
    h, w = bw.shape
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    rotated = cv2.warpAffine(bw, matrix, (w, h), flags=cv2.INTER_CUBIC, borderValue=255)
    # Rotation smooths edges into greys: make it black and white again.
    return cv2.threshold(rotated, 127, 255, cv2.THRESH_BINARY)[1]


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
    page = ocr_image(img)
    return OcrResult(page.text, "ocr", confidence=page.confidence)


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
    weighted = []  # (confidence, chars) per page; text-layer pages are exact (100)
    with _open_pdf(path) as pdf:
        pages = len(pdf.pages)
        for number, page in enumerate(pdf.pages, start=1):
            layer = (page.extract_text() or "").strip()
            if len(layer) >= MIN_TEXT_LAYER_CHARS:
                parts.append(layer)
                weighted.append((100.0, len(layer)))
                used_layer = True
            elif number <= settings.OCR_MAX_PAGES:
                image = page.to_image(resolution=RENDER_DPI).original
                page_result = ocr_image(image)
                parts.append(page_result.text)
                weighted.append((page_result.confidence, page_result.chars))
                used_ocr = True
            else:
                parts.append(f"[Page {number} not read: only the first {settings.OCR_MAX_PAGES} scanned pages are read]")
    method = "pdf_text+ocr" if used_layer and used_ocr else "ocr" if used_ocr else "pdf_text"
    confidence = None
    if used_ocr:
        chars = sum(c for _, c in weighted)
        confidence = round(sum(s * c for s, c in weighted) / chars, 1) if chars else 0.0
    return OcrResult("\n\n".join(p.strip() for p in parts), method, pages, confidence)


# Tesseract often reads a bullet "•" as "e", "o", "¢", "«" or "©". At the start of a line and
# followed by a capital letter, those are bullets, not words.
BULLET_RE = re.compile(r"^(?:[eo¢«©®•·*]) (?=[A-Z])")

READERS = {"text": _read_text_file, "image": _read_image, "pdf": _read_pdf}


def clean_text(text):
    """Normalise Unicode (NFC), trim spaces, fix misread bullets, drop blank runs."""
    text = unicodedata.normalize("NFC", text).replace("\x0c", "\n")  # \x0c = Tesseract page break
    lines = [BULLET_RE.sub("• ", re.sub(r"[ \t]+", " ", line).strip()) for line in text.splitlines()]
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
