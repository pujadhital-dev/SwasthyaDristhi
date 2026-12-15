"""Checks for uploaded medical documents: size, extension and real file content."""
import codecs
from pathlib import Path

from rest_framework import serializers

from .models import FileType

MAX_UPLOAD_MB = 20
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

# extension -> file_type stored on the document
ALLOWED_EXTENSIONS = {
    ".pdf": FileType.PDF,
    ".jpg": FileType.IMAGE,
    ".jpeg": FileType.IMAGE,
    ".png": FileType.IMAGE,
    ".txt": FileType.TEXT,
}

# The first bytes every real file of that kind starts with.
SIGNATURES = {
    ".pdf": (b"%PDF-",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
}

CONTENT_TYPES = {
    FileType.PDF: "application/pdf",
    FileType.TEXT: "text/plain; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def clean_file_name(name):
    """Keep only the base name (no folders) and cap its length."""
    base = Path(str(name).replace("\\", "/")).name.strip() or "document"
    if len(base) > 255:
        stem, ext = Path(base).stem, Path(base).suffix
        base = stem[: 255 - len(ext)] + ext
    return base


def _looks_like_text(head):
    if b"\x00" in head:
        return False
    try:
        # Incremental decoder: a multi-byte character cut at the end of `head` is fine.
        codecs.getincrementaldecoder("utf-8")().decode(head, final=False)
    except UnicodeDecodeError:
        return False
    return True


def validate_document_file(upload):
    """
    Returns the file_type for a valid upload, or raises ValidationError.
    The extension alone is not trusted: the first bytes must match it too, so a renamed
    program or HTML page cannot be stored as a "PDF".
    """
    if upload.size == 0:
        raise serializers.ValidationError("The file is empty.")
    if upload.size > MAX_UPLOAD_BYTES:
        raise serializers.ValidationError(f"The file is larger than {MAX_UPLOAD_MB} MB.")

    ext = Path(upload.name).suffix.lower()
    file_type = ALLOWED_EXTENSIONS.get(ext)
    if file_type is None:
        raise serializers.ValidationError("Upload a PDF, JPG, PNG or TXT file.")

    upload.seek(0)
    head = upload.read(2048)
    upload.seek(0)

    if file_type == FileType.TEXT:
        ok = _looks_like_text(head)
    else:
        ok = head.startswith(SIGNATURES[ext])
    if not ok:
        raise serializers.ValidationError("This file does not look like a real PDF, JPG, PNG or text file.")
    return file_type


def content_type_for(document):
    """MIME type used when sending a stored document back to the browser."""
    if document.file_type == FileType.IMAGE:
        return CONTENT_TYPES.get(Path(document.file.name).suffix.lower(), "application/octet-stream")
    return CONTENT_TYPES.get(document.file_type, "application/octet-stream")
