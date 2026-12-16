"""
Medical record models, matching the SwasthyaDrishti MongoDB schema:

    documents  patient_id, uploaded_by, file_url, file_type, doc_category, document_date,
               processing_status, error_message, ocr_text, entities{}, xray_finding{},
               chunks[], created_at
               (+ file_name, file_size: the original name and size, for display)
    vitals     patient_id, document_id, type, verified, value, value_2, unit, measured_at,
               source
               (+ verified_by, verified_at, created_at: who confirmed a value, and when)
"""
import uuid
from pathlib import Path

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.accounts.models import PatientProfile


class DocCategory(models.TextChoices):
    LAB_REPORT = "lab_report", "Lab report"
    PRESCRIPTION = "prescription", "Prescription"
    CHEST_XRAY = "chest_xray", "Chest X-ray"
    CLINICAL_NOTE = "clinical_note", "Clinical note"
    OTHER = "other", "Other"


class FileType(models.TextChoices):
    PDF = "pdf", "PDF"
    IMAGE = "image", "Image"
    TEXT = "text", "Text"


class ProcessingStatus(models.TextChoices):
    """Where a document is in the OCR / NLP pipeline. New uploads start as UPLOADED."""

    UPLOADED = "uploaded", "Queued"
    PROCESSING = "processing", "Reading"
    DONE = "done", "Processed"
    FAILED = "failed", "Failed"


def document_upload_path(document, filename):
    """
    documents/<patient_code>/<random>.<ext>

    The stored name is random so it never exposes the patient's original file name;
    the original name is kept in MedicalDocument.file_name for display.
    """
    ext = Path(filename).suffix.lower()
    return f"documents/{document.patient.patient_code}/{uuid.uuid4().hex}{ext}"


class MedicalDocument(models.Model):
    patient = models.ForeignKey(PatientProfile, on_delete=models.CASCADE, related_name="documents")
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    # Path of the file on disk (under MEDIA_ROOT), stored in the "file_url" field of the schema.
    file = models.FileField(upload_to=document_upload_path, db_column="file_url")
    file_name = models.CharField(max_length=255, help_text="Original name of the uploaded file")
    file_type = models.CharField(max_length=10, choices=FileType.choices)
    file_size = models.PositiveIntegerField(default=0, help_text="Bytes")
    doc_category = models.CharField(max_length=20, choices=DocCategory.choices, default=DocCategory.OTHER)
    document_date = models.DateField(help_text="Date written on the report")
    processing_status = models.CharField(
        max_length=12, choices=ProcessingStatus.choices, default=ProcessingStatus.UPLOADED
    )
    error_message = models.CharField(max_length=300, blank=True)
    # Filled by the OCR / NLP / computer-vision / RAG pipeline (next steps).
    ocr_text = models.TextField(blank=True)
    # 0-100: how sure OCR was. Empty when the text was exact (text file, PDF text layer) or not read yet.
    ocr_confidence = models.FloatField(null=True, blank=True)
    entities = models.JSONField(default=dict, blank=True)  # {diagnoses[], medicines[], lab_tests[]}
    xray_finding = models.JSONField(null=True, blank=True)  # {label, confidence, bbox, annotated_image_url}
    chunks = models.JSONField(default=list, blank=True)  # [{chunk_text, faiss_id}]
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "documents"
        indexes = [
            models.Index(fields=["patient", "document_date"], name="documents_patient_date_idx"),
            models.Index(fields=["created_at"], name="documents_created_idx"),
        ]

    def __str__(self):
        return f"{self.file_name} ({self.patient_id})"


class VitalType(models.TextChoices):
    BP = "bp", "Blood pressure"
    BLOOD_SUGAR = "blood_sugar", "Fasting blood sugar"
    HBA1C = "hba1c", "HbA1c"
    PULSE = "pulse", "Pulse"
    WEIGHT = "weight", "Weight"
    SPO2 = "spo2", "SpO2"


# The unit is fixed per type, so readings of one type can always be compared on one chart.
VITAL_UNITS = {
    VitalType.BP: "mmHg",
    VitalType.BLOOD_SUGAR: "mg/dL",
    VitalType.HBA1C: "%",
    VitalType.PULSE: "bpm",
    VitalType.WEIGHT: "kg",
    VitalType.SPO2: "%",
}


class VitalSource(models.TextChoices):
    MANUAL = "manual", "Entered by the patient"
    EXTRACTED = "extracted", "Read from a report"


class VitalReading(models.Model):
    """One measurement. For blood pressure, value = systolic and value_2 = diastolic."""

    patient = models.ForeignKey(PatientProfile, on_delete=models.CASCADE, related_name="vitals")
    type = models.CharField(max_length=15, choices=VitalType.choices)
    value = models.FloatField()
    value_2 = models.FloatField(null=True, blank=True)
    unit = models.CharField(max_length=10)
    measured_at = models.DateField()
    source = models.CharField(max_length=10, choices=VitalSource.choices, default=VitalSource.MANUAL)
    # Values read by the AI stay unverified until the doctor confirms them.
    verified = models.BooleanField(default=False)
    document = models.ForeignKey(
        MedicalDocument, on_delete=models.SET_NULL, null=True, blank=True, related_name="vitals"
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "vitals"
        indexes = [
            models.Index(fields=["patient", "type", "measured_at"], name="vitals_patient_type_idx"),
            models.Index(fields=["patient", "verified"], name="vitals_patient_verified_idx"),
        ]

    def __str__(self):
        return f"{self.type}={self.value} ({self.patient_id}, {self.measured_at})"
