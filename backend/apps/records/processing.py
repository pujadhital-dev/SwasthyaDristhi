"""
Document processing pipeline, run in background threads.

    upload / reprocess -> enqueue(doc_id) -> worker thread -> process_document(doc_id)

Status flow:  uploaded -> processing -> done | failed (error_message says why)

Threads keep the setup simple (no Redis or worker process). The trade-off: work in progress
is lost if the server stops. Such documents stay "uploaded" or "processing"; run
`python manage.py process_documents` to pick them up again.

Later steps (NLP entities, chest X-ray model, RAG chunks) plug in after OCR in process_document.
"""
import logging
import threading
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import connection, transaction

from .models import DocCategory, MedicalDocument, ProcessingStatus
from .ocr import OcrError, extract_text

logger = logging.getLogger(__name__)

GENERIC_ERROR = "Something went wrong while reading this file. Try again later."

_executor = None
_executor_lock = threading.Lock()


def _get_executor():
    global _executor
    with _executor_lock:
        if _executor is None:
            _executor = ThreadPoolExecutor(
                max_workers=max(1, settings.DOCUMENT_PROCESSING_WORKERS), thread_name_prefix="doc-processing"
            )
        return _executor


def enqueue(doc_id):
    """Process a document in the background once the current database work is committed."""
    if not settings.DOCUMENT_PROCESSING_ENABLED:
        return
    transaction.on_commit(lambda: _get_executor().submit(_run_in_thread, doc_id))


def _run_in_thread(doc_id):
    try:
        process_document(doc_id)
    except Exception:  # never let a worker thread die silently
        logger.exception("Processing document %s crashed", doc_id)
    finally:
        connection.close()  # each thread opens its own connection; release it


def _set(doc_id, **fields):
    MedicalDocument.objects.filter(pk=doc_id).update(**fields)


def process_document(doc_id):
    """
    Run the pipeline for one document. Returns True if it ran, False if the document was not
    waiting (missing, or already claimed by another worker).
    """
    # Claim: only one worker can move a document from "uploaded" to "processing".
    claimed = MedicalDocument.objects.filter(pk=doc_id, processing_status=ProcessingStatus.UPLOADED).update(
        processing_status=ProcessingStatus.PROCESSING, error_message=""
    )
    if not claimed:
        return False
    doc = MedicalDocument.objects.get(pk=doc_id)

    try:
        if doc.doc_category == DocCategory.CHEST_XRAY:
            # X-ray images have no text to read; the computer-vision step will handle them.
            _set(doc_id, ocr_text="", ocr_confidence=None, processing_status=ProcessingStatus.DONE)
            return True

        result = extract_text(doc.file.path, doc.file_type)
        logger.info(
            "Document %s read by %s: %d pages, %d characters, confidence %s",
            doc_id, result.method, result.pages, len(result.text), result.confidence,
        )
        if not result.text:
            _set(
                doc_id,
                ocr_text="",
                ocr_confidence=None,
                processing_status=ProcessingStatus.FAILED,
                error_message="No text could be found. Upload a clearer photo or scan.",
            )
            return True
        _set(
            doc_id,
            ocr_text=result.text,
            ocr_confidence=result.confidence,
            processing_status=ProcessingStatus.DONE,
            error_message="",
        )
    except OcrError as exc:
        _set(doc_id, processing_status=ProcessingStatus.FAILED, error_message=str(exc)[:300])
    except FileNotFoundError:
        _set(doc_id, processing_status=ProcessingStatus.FAILED, error_message="The file is missing from storage.")
    except Exception:
        logger.exception("Unexpected error while processing document %s", doc_id)
        _set(doc_id, processing_status=ProcessingStatus.FAILED, error_message=GENERIC_ERROR)
    return True


def reset_for_processing(doc_id):
    """
    Put a finished or failed document back in the queue. Returns False when it is already
    waiting or being read (so it is never read twice at once).
    """
    return bool(
        MedicalDocument.objects.filter(
            pk=doc_id, processing_status__in=[ProcessingStatus.DONE, ProcessingStatus.FAILED]
        ).update(processing_status=ProcessingStatus.UPLOADED, error_message="")
    )
