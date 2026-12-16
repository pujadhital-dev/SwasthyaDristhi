"""Tests for the OCR pipeline (apps/records/ocr.py, processing.py) and the document detail / reprocess API."""
import io
import shutil
import tempfile
import unittest
from unittest import mock

from django.core.files.base import ContentFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import CareAssignment

from . import ocr, processing
from .models import MedicalDocument, ProcessingStatus
from .tests import make_doctor, make_patient

TEMP_MEDIA = tempfile.mkdtemp()
HAS_TESSERACT = shutil.which("tesseract") is not None


def paddle_ready():
    """PaddleOCR is installed and the configured models are already downloaded (tests never download)."""
    import importlib.util
    from pathlib import Path

    from django.conf import settings

    models = Path.home() / ".paddlex" / "official_models"
    return importlib.util.find_spec("paddleocr") is not None and all(
        (models / name).is_dir() for name in (settings.OCR_PADDLE_DET_MODEL, settings.OCR_PADDLE_REC_MODEL)
    )


def text_pdf(lines):
    """A small valid one-page PDF whose text layer contains `lines`."""
    stream = "BT /F1 12 Tf 72 720 Td 16 TL " + " ".join(f"({line}) '" for line in lines) + " ET"
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        "/Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = "%PDF-1.4\n", []
    for i, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{body}\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n"
    out += "".join(f"{o:010d} 00000 n \n" for o in offsets)
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF"
    return out.encode()


def image_bytes(fmt="PNG", text=None, size=(900, 300)):
    from PIL import Image, ImageDraw

    img = Image.new("RGB", size, "white")
    if text:
        ImageDraw.Draw(img).text((40, 120), text, fill="black", font_size=48)
    buf = io.BytesIO()
    img.save(buf, fmt)
    return buf.getvalue()


@override_settings(MEDIA_ROOT=TEMP_MEDIA, DOCUMENT_PROCESSING_ENABLED=False)
class OcrPipelineTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.ram = make_patient("ram@example.com", "SD-2026-00001")
        self.sita = make_patient("sita@example.com", "SD-2026-00002")
        self.doctor = make_doctor("doc@clinic.com", "NMC-1")
        CareAssignment.objects.create(patient=self.ram.patient_profile, doctor=self.doctor.doctor_profile)
        self.client = APIClient()

    def make_doc(self, name, content, file_type, category="lab_report"):
        doc = MedicalDocument(
            patient=self.ram.patient_profile,
            uploaded_by=self.ram,
            file_name=name,
            file_type=file_type,
            file_size=len(content),
            doc_category=category,
            document_date=timezone.localdate(),
        )
        doc.file.save(name, ContentFile(content), save=False)
        doc.save()
        return doc

    def run_pipeline(self, doc):
        self.assertTrue(processing.process_document(doc.pk))
        doc.refresh_from_db()
        return doc

    # --- Per file type ------------------------------------------------------------

    def test_text_file_is_read_directly(self):
        doc = self.run_pipeline(self.make_doc("note.txt", "रक्तचाप   140/90\n\n\n\nHbA1c 8.2 %".encode(), "text"))
        self.assertEqual(doc.processing_status, ProcessingStatus.DONE)
        self.assertEqual(doc.ocr_text, "रक्तचाप 140/90\n\nHbA1c 8.2 %")

    def test_pdf_text_layer_is_used_without_ocr(self):
        pdf = text_pdf(["Complete Blood Count report", "Haemoglobin 13.2 g/dL"])
        with mock.patch.object(ocr, "ocr_image") as ocr_image:
            doc = self.run_pipeline(self.make_doc("cbc.pdf", pdf, "pdf"))
        ocr_image.assert_not_called()
        self.assertEqual(doc.processing_status, ProcessingStatus.DONE)
        self.assertIn("Haemoglobin 13.2 g/dL", doc.ocr_text)
        self.assertIsNone(doc.ocr_confidence)  # exact text, no OCR

    def test_scanned_pdf_pages_are_ocrd(self):
        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (600, 800), "white").save(buf, "PDF")  # image-only PDF: no text layer
        with mock.patch.object(ocr, "ocr_image", return_value=ocr.OcrPage("Fasting glucose 168 mg/dL", 80.0, 25)) as ocr_image:
            doc = self.run_pipeline(self.make_doc("scan.pdf", buf.getvalue(), "pdf"))
        ocr_image.assert_called_once()
        self.assertEqual(doc.ocr_text, "Fasting glucose 168 mg/dL")
        self.assertEqual(doc.ocr_confidence, 80.0)

    def test_image_is_ocrd(self):
        with mock.patch.object(ocr, "ocr_image", return_value=ocr.OcrPage("  Creatinine 1.9  ", 91.0, 18)) as ocr_image:
            doc = self.run_pipeline(self.make_doc("photo.png", image_bytes(), "image"))
        ocr_image.assert_called_once()
        self.assertEqual((doc.processing_status, doc.ocr_text), (ProcessingStatus.DONE, "Creatinine 1.9"))
        self.assertEqual(doc.ocr_confidence, 91.0)

    def test_chest_xray_skips_ocr(self):
        with mock.patch.object(ocr, "ocr_image") as ocr_image:
            doc = self.run_pipeline(self.make_doc("xray.png", image_bytes(), "image", category="chest_xray"))
        ocr_image.assert_not_called()
        self.assertEqual(doc.processing_status, ProcessingStatus.DONE)

    # --- Failures --------------------------------------------------------------

    def test_broken_pdf_fails_with_message(self):
        doc = self.run_pipeline(self.make_doc("bad.pdf", b"%PDF-1.4\nnot really a pdf", "pdf"))
        self.assertEqual(doc.processing_status, ProcessingStatus.FAILED)
        self.assertIn("could not be opened", doc.error_message)

    @override_settings(OCR_ENGINE="tesseract")
    def test_missing_tesseract_fails_with_message(self):
        import pytesseract

        with mock.patch.object(pytesseract, "get_languages", side_effect=pytesseract.TesseractNotFoundError()):
            doc = self.run_pipeline(self.make_doc("photo.png", image_bytes(), "image"))
        self.assertEqual(doc.processing_status, ProcessingStatus.FAILED)
        self.assertIn("not installed", doc.error_message)

    def test_blank_result_fails(self):
        with mock.patch.object(ocr, "ocr_image", return_value=ocr.OcrPage(" \n ", 0.0, 3)):
            doc = self.run_pipeline(self.make_doc("blank.png", image_bytes(), "image"))
        self.assertEqual(doc.processing_status, ProcessingStatus.FAILED)
        self.assertIn("No text", doc.error_message)

    def test_unexpected_error_is_hidden(self):
        with mock.patch.object(processing, "extract_text", side_effect=ValueError("internal detail")):
            doc = self.run_pipeline(self.make_doc("note.txt", b"hello", "text"))
        self.assertEqual((doc.processing_status, doc.error_message), (ProcessingStatus.FAILED, processing.GENERIC_ERROR))

    def test_document_is_only_processed_once(self):
        doc = self.make_doc("note.txt", b"hello", "text")
        self.assertTrue(processing.process_document(doc.pk))
        self.assertFalse(processing.process_document(doc.pk))  # already done, not claimed again

    # --- Helpers ---------------------------------------------------------------

    def test_default_language_is_english(self):
        import pytesseract

        with mock.patch.object(pytesseract, "get_languages", return_value=["eng", "nep", "osd"]):
            self.assertEqual(ocr.ocr_languages(), "eng")  # installed extra packs are not used

    @override_settings(OCR_LANGUAGES="eng+hin")
    def test_language_fallback_when_a_pack_is_missing(self):
        import pytesseract

        with mock.patch.object(pytesseract, "get_languages", return_value=["eng", "osd"]):
            self.assertEqual(ocr.ocr_languages(), "eng")
        with mock.patch.object(pytesseract, "get_languages", return_value=["osd"]), self.assertRaises(ocr.OcrError):
            ocr.ocr_languages()

    def test_low_confidence_words_and_empty_lines_are_dropped(self):
        words = [
            (1, 1, 1, "HbA1c", 95.0), (1, 1, 1, "8.2", 92.0), (1, 1, 1, "%", 88.0),
            (1, 1, 2, "~", 10.0), (1, 1, 2, "ee,", 12.0),  # junk line: removed entirely
            (1, 2, 1, "Creatinine", 90.0), (1, 2, 1, "x7#", 20.0), (1, 2, 1, "1.9", 91.0),
        ]
        self.assertEqual(ocr.words_to_text(words), "HbA1c 8.2 %\n\nCreatinine 1.9")
        self.assertEqual(ocr.score_words([]), 0.0)
        # Long words weigh more than stray marks.
        self.assertGreater(ocr.score_words([(1, 1, 1, "Haemoglobin", 90.0), (1, 1, 1, "~", 10.0)]), 80)

    def test_best_layout_mode_wins(self):
        low = [(1, 1, 1, "Hea", 40.0)]
        high = [(1, 1, 1, "Healius", 95.0), (1, 1, 1, "Pathology", 93.0)]
        with mock.patch.object(ocr, "_read_words", side_effect=[low, high]) as read:
            page = ocr.tesseract_ocr_image(Image.new("RGB", (400, 100), "white"), "eng")
        self.assertEqual([c.args[2] for c in read.call_args_list], [3, 6])
        self.assertEqual(page.text, "Healius Pathology")
        self.assertGreater(page.confidence, 90)

    def test_misread_bullets_are_fixed(self):
        self.assertEqual(ocr.clean_text("e Blood pressure 140\n¢ Alert\none two"), "• Blood pressure 140\n• Alert\none two")

    def test_preprocess_upscales_and_binarises(self):
        from PIL import Image

        img = Image.open(io.BytesIO(image_bytes(text="HbA1c 8.2", size=(600, 200))))
        out = ocr.preprocess(img)
        self.assertEqual(out.width, ocr.MIN_OCR_WIDTH)
        self.assertLessEqual(set(out.getdata()), {0, 255})

    # --- PaddleOCR --------------------------------------------------------------

    def test_paddle_is_the_default_engine(self):
        img = Image.new("RGB", (400, 100), "white")
        page = ocr.OcrPage("x", 90.0, 1)
        with mock.patch.object(ocr, "paddle_ocr_image", return_value=page) as paddle, \
                mock.patch.object(ocr, "tesseract_ocr_image") as tesseract:
            self.assertIs(ocr.ocr_image(img), page)
        paddle.assert_called_once_with(img)
        tesseract.assert_not_called()
        with override_settings(OCR_ENGINE="tesseract"), \
                mock.patch.object(ocr, "ocr_languages", return_value="eng"), \
                mock.patch.object(ocr, "tesseract_ocr_image", return_value=page) as tesseract:
            ocr.ocr_image(img)
        tesseract.assert_called_once_with(img, "eng")

    def test_paddle_lines_are_put_in_reading_order(self):
        L = ocr.TextLine
        lines = [
            L(300, 102, 420, 128, "Jane Doe", 0.99),   # same row as "Name:", a little lower
            L(40, 100, 140, 130, "Name:", 0.98),
            L(40, 140, 140, 170, "Age:", 0.97),
            L(40, 260, 300, 290, "VITALS", 0.99),      # big gap above: new paragraph
        ]
        self.assertEqual(ocr.lines_to_text(lines), "Name: Jane Doe\nAge:\n\nVITALS")
        self.assertEqual(ocr.lines_to_text([]), "")

    def test_paddle_drops_unsure_and_empty_lines(self):
        L = ocr.TextLine
        lines = [
            L(0, 0, 400, 30, "Haemoglobin 13.2", 0.96),
            L(0, 40, 100, 70, "3CR", 0.3),   # unsure: logo text
            L(0, 80, 50, 110, "—→", 0.99),   # no letters or digits
        ]
        with mock.patch.object(ocr, "_read_lines", return_value=lines):
            page = ocr.paddle_ocr_image(Image.new("RGB", (400, 120), "white"))
        self.assertEqual(page.text, "Haemoglobin 13.2")
        self.assertEqual(page.confidence, 96.0)

    def test_paddle_missing_fails_with_message(self):
        with mock.patch.object(ocr, "_paddle", None), mock.patch.dict("sys.modules", {"paddleocr": None}):
            doc = self.run_pipeline(self.make_doc("photo.png", image_bytes(), "image"))
        self.assertEqual(doc.processing_status, ProcessingStatus.FAILED)
        self.assertEqual(doc.error_message, "OCR is not available on the server.")

    @unittest.skipUnless(paddle_ready(), "PaddleOCR or its models are not installed")
    def test_real_paddle_ocr_on_rendered_text(self):
        doc = self.run_pipeline(self.make_doc("lab.png", image_bytes(text="Glucose 168 mg/dL", size=(900, 250)), "image"))
        self.assertEqual(doc.processing_status, ProcessingStatus.DONE, doc.error_message)
        self.assertIn("168", doc.ocr_text)
        self.assertGreater(doc.ocr_confidence, 80)

    @unittest.skipUnless(HAS_TESSERACT, "tesseract is not installed")
    @override_settings(OCR_ENGINE="tesseract")
    def test_real_ocr_on_rendered_text(self):
        doc = self.run_pipeline(self.make_doc("lab.png", image_bytes(text="Glucose 168 mg/dL", size=(900, 250)), "image"))
        self.assertEqual(doc.processing_status, ProcessingStatus.DONE, doc.error_message)
        self.assertIn("168", doc.ocr_text)

    # --- Background queue, API, command -----------------------------------------------

    @override_settings(DOCUMENT_PROCESSING_ENABLED=True)
    def test_upload_queues_processing_after_commit(self):
        executor = mock.Mock()
        self.client.force_authenticate(self.ram)
        with mock.patch.object(processing, "_get_executor", return_value=executor), self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                "/api/patient/documents/",
                {"file": ContentFile(b"hello", name="n.txt"), "doc_category": "clinical_note",
                 "document_date": timezone.localdate().isoformat()},
                format="multipart",
            )
        self.assertEqual(res.status_code, 201, res.data)
        executor.submit.assert_called_once_with(processing._run_in_thread, MedicalDocument.objects.get().pk)

    def test_detail_includes_text_and_is_access_checked(self):
        doc = self.run_pipeline(self.make_doc("note.txt", b"Diagnosis: hypertension", "text"))
        url = f"/api/documents/{doc.pk}/"
        for user in (self.ram, self.doctor):
            self.client.force_authenticate(user)
            res = self.client.get(url)
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.data["ocr_text"], "Diagnosis: hypertension")
        self.client.force_authenticate(self.ram)
        self.assertNotIn("ocr_text", self.client.get("/api/patient/documents/").data[0])  # lists stay small
        self.client.force_authenticate(self.sita)
        self.assertEqual(self.client.get(url).status_code, 404)

    @override_settings(DOCUMENT_PROCESSING_ENABLED=True)
    def test_reprocess(self):
        doc = self.make_doc("note.txt", b"hello", "text")
        url = f"/api/documents/{doc.pk}/reprocess/"
        self.client.force_authenticate(self.ram)
        self.assertEqual(self.client.post(url).status_code, 409)  # still waiting

        self.run_pipeline(doc)
        with mock.patch.object(processing, "_get_executor") as get_executor, self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["processing_status"], "uploaded")
        get_executor.return_value.submit.assert_called_once()

        self.client.force_authenticate(self.sita)
        self.assertEqual(self.client.post(url).status_code, 404)

    def test_management_command_picks_up_waiting_and_failed(self):
        waiting = self.make_doc("a.txt", b"waiting", "text")
        failed = self.make_doc("b.txt", b"failed before", "text")
        MedicalDocument.objects.filter(pk=failed.pk).update(processing_status=ProcessingStatus.FAILED)

        call_command("process_documents", stdout=io.StringIO())
        waiting.refresh_from_db()
        failed.refresh_from_db()
        self.assertEqual(waiting.processing_status, ProcessingStatus.DONE)
        self.assertEqual(failed.processing_status, ProcessingStatus.FAILED)  # needs --failed

        call_command("process_documents", "--failed", stdout=io.StringIO())
        failed.refresh_from_db()
        self.assertEqual((failed.processing_status, failed.ocr_text), (ProcessingStatus.DONE, "failed before"))
