"""Serializers for documents and vitals (/api/patient/..., /api/doctor/...)."""
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.admin_serializers import age_from

from .models import VITAL_UNITS, DocCategory, MedicalDocument, VitalReading, VitalSource, VitalType
from .validators import clean_file_name, validate_document_file

# Plausible ranges to catch typing mistakes (not medical limits). Same as the React form.
VITAL_RANGES = {
    VitalType.BP: (60, 260),
    VitalType.BLOOD_SUGAR: (20, 600),
    VitalType.HBA1C: (3, 20),
    VitalType.PULSE: (25, 250),
    VitalType.WEIGHT: (2, 300),
    VitalType.SPO2: (50, 100),
}
DIASTOLIC_RANGE = (30, 160)


def not_in_future(value):
    if value > timezone.localdate():
        raise serializers.ValidationError("The date cannot be in the future.")
    return value


def number(value):
    """Whole numbers as int (120, not 120.0) so the JSON reads naturally."""
    if value is None:
        return None
    return int(value) if float(value).is_integer() else value


# --- Documents --------------------------------------------------------------


class DocumentSerializer(serializers.Serializer):
    """
    Read shape of a document. Context flags:
        with_patient  add the patient's name and code (doctor views)
        with_text     add ocr_text (detail view only: lists stay small)
    """

    def to_representation(self, doc):
        data = {
            "id": str(doc.pk),
            "patient_id": str(doc.patient.user_id),
            "file_name": doc.file_name,
            "file_type": doc.file_type,
            "file_size": doc.file_size,
            "doc_category": doc.doc_category,
            "document_date": doc.document_date.isoformat(),
            "created_at": doc.created_at.isoformat(),
            "processing_status": doc.processing_status,
            "error_message": doc.error_message,
            "ocr_confidence": round(doc.ocr_confidence) if doc.ocr_confidence is not None else None,
            "entities": doc.entities or {},
            "xray_finding": doc.xray_finding,
        }
        if self.context.get("with_patient"):
            data["patient_name"] = doc.patient.user.full_name
            data["patient_code"] = doc.patient.patient_code
        if self.context.get("with_text"):
            data["ocr_text"] = doc.ocr_text
        return data


class DocumentUploadSerializer(serializers.Serializer):
    """multipart/form-data: file, doc_category, document_date"""

    file = serializers.FileField()
    doc_category = serializers.ChoiceField(choices=DocCategory.choices, default=DocCategory.OTHER)
    document_date = serializers.DateField()

    def validate_file(self, upload):
        self._file_type = validate_document_file(upload)
        return upload

    def validate_document_date(self, value):
        return not_in_future(value)

    def create(self, validated_data):
        upload = validated_data["file"]
        return MedicalDocument.objects.create(
            patient=self.context["patient"],
            uploaded_by=self.context.get("user"),
            file=upload,
            file_name=clean_file_name(upload.name),
            file_type=self._file_type,
            file_size=upload.size,
            doc_category=validated_data["doc_category"],
            document_date=validated_data["document_date"],
        )


# --- Vitals -----------------------------------------------------------------


class VitalSerializer(serializers.Serializer):
    def to_representation(self, v):
        return {
            "id": str(v.pk),
            "patient_id": str(v.patient.user_id),
            "type": v.type,
            "value": number(v.value),
            "value_2": number(v.value_2),
            "unit": v.unit,
            "measured_at": v.measured_at.isoformat(),
            "source": v.source,
            "verified": v.verified,
            "document_id": str(v.document_id) if v.document_id else None,
            "verified_at": v.verified_at.isoformat() if v.verified_at else None,
            "created_at": v.created_at.isoformat(),
        }


class VitalCreateSerializer(serializers.Serializer):
    """A reading the patient enters by hand. JSON: type, value, value_2 (BP only), measured_at"""

    type = serializers.ChoiceField(choices=VitalType.choices)
    value = serializers.FloatField()
    value_2 = serializers.FloatField(required=False, allow_null=True)
    measured_at = serializers.DateField()

    def validate_measured_at(self, value):
        return not_in_future(value)

    def validate(self, attrs):
        vtype, value, value_2 = attrs["type"], attrs["value"], attrs.get("value_2")
        lo, hi = VITAL_RANGES[vtype]
        if not lo <= value <= hi:
            raise serializers.ValidationError({"value": f"Enter a value between {lo} and {hi}."})

        if vtype == VitalType.BP:
            lo2, hi2 = DIASTOLIC_RANGE
            if value_2 is None or not lo2 <= value_2 <= hi2:
                raise serializers.ValidationError({"value_2": f"Enter the lower number (diastolic), {lo2}–{hi2}."})
            if value_2 >= value:
                raise serializers.ValidationError(
                    {"value_2": "The upper number (systolic) must be higher than the lower one."}
                )
        else:
            attrs["value_2"] = None
        return attrs

    def create(self, validated_data):
        return VitalReading.objects.create(
            patient=self.context["patient"],
            unit=VITAL_UNITS[validated_data["type"]],
            source=VitalSource.MANUAL,
            # The patient typed it in themselves: there is no AI reading for the doctor to check.
            verified=True,
            **validated_data,
        )


# --- Patients as the doctor sees them ---------------------------------------


def patient_row(assignment, stats=None):
    """
    One assigned patient for the doctor dashboard.
    stats: {"document_count", "last_upload", "unverified_count"} from DoctorPatientListView.
    """
    profile = assignment.patient
    user = profile.user
    stats = stats or {}
    last_upload = stats.get("last_upload")
    return {
        "id": str(user.pk),
        "patient_code": profile.patient_code,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "dob": profile.dob.isoformat() if profile.dob else None,
        "age": age_from(profile.dob),
        "gender": profile.gender,
        "blood_group": profile.blood_group,
        "allergies": profile.allergies,
        "chronic_conditions": profile.chronic_conditions,
        "assigned_at": assignment.assigned_at.isoformat(),
        "document_count": stats.get("document_count", 0),
        "last_upload": last_upload.isoformat() if last_upload else None,
        "unverified_count": stats.get("unverified_count", 0),
    }


def doctor_card(assignment):
    """The patient's assigned doctor, as shown on the patient dashboard."""
    if assignment is None:
        return None
    doctor = assignment.doctor
    return {
        "id": str(doctor.user_id),
        "full_name": doctor.user.full_name,
        "specialty": doctor.specialty,
        "qualification": doctor.qualification,
        "nmc_number": doctor.nmc_number,
        "assigned_at": assignment.assigned_at.isoformat(),
    }
