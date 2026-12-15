"""
Documents and vitals API.

    /api/patient/...  the logged-in patient's own records
    /api/doctor/...   records of patients actively assigned to the logged-in doctor
    /api/documents/<id>/...    one document (details, file, reprocess), for the patient or their doctor
"""
from django.db import transaction
from django.db.models import Count, Max
from django.http import FileResponse, Http404
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import AssignmentStatus, AuditAction, AuditLog, CareAssignment
from apps.accounts.permissions import IsDoctor, IsPatient

from .access import (
    active_assignments_of,
    assigned_patient_ids,
    assignment_or_404,
    can_view_patient_records,
    is_object_id,
    patient_profile_of,
)
from .models import DocCategory, MedicalDocument, ProcessingStatus, VitalReading, VitalType
from .processing import enqueue, reset_for_processing
from .serializers import (
    DocumentSerializer,
    DocumentUploadSerializer,
    VitalCreateSerializer,
    VitalSerializer,
    doctor_card,
    patient_row,
)
from .validators import content_type_for

DOCTOR_DOCUMENT_LIMIT = 200  # newest documents returned on the doctor's "all documents" page


def documents_of(patient_profile):
    """A patient's documents, newest report date first."""
    return (
        MedicalDocument.objects.filter(patient=patient_profile)
        .select_related("patient")
        .order_by("-document_date", "-created_at")
    )


def vitals_of(patient_profile, vital_type=None):
    """A patient's vitals, oldest first (the order charts draw them in)."""
    qs = VitalReading.objects.filter(patient=patient_profile).select_related("patient")
    if vital_type:
        if vital_type not in VitalType.values:
            raise Http404("Unknown vital type.")
        qs = qs.filter(type=vital_type)
    return qs.order_by("measured_at", "created_at")


# --- Patient: own records -----------------------------------------------------


class PatientDocumentListCreateView(APIView):
    """
    GET  /api/patient/documents/            -> [document]
    POST /api/patient/documents/  (multipart: file, doc_category, document_date) -> document
    """

    permission_classes = [IsPatient]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        docs = documents_of(patient_profile_of(request.user))
        return Response(DocumentSerializer(docs, many=True).data)

    def post(self, request):
        patient = patient_profile_of(request.user)
        serializer = DocumentUploadSerializer(
            data=request.data, context={"patient": patient, "user": request.user}
        )
        serializer.is_valid(raise_exception=True)
        doc = serializer.save()
        AuditLog.record(request.user, AuditAction.UPLOAD_DOCUMENT, doc.pk)
        enqueue(doc.pk)  # OCR runs in the background; the client polls the status
        return Response(DocumentSerializer(doc).data, status=status.HTTP_201_CREATED)


class PatientDocumentDetailView(APIView):
    """
    DELETE /api/patient/documents/<id>/  -> 204
    A patient deletes one of their own uploads: the database record and the stored file.
    Readings that were read from it are kept (their document link becomes empty).
    Doctors cannot delete documents.
    """

    permission_classes = [IsPatient]

    def delete(self, request, pk):
        if not is_object_id(pk):
            raise Http404
        doc = documents_of(patient_profile_of(request.user)).filter(pk=pk).first()
        if doc is None:
            raise Http404
        storage, file_name, doc_pk = doc.file.storage, doc.file.name, doc.pk
        doc.delete()
        AuditLog.record(request.user, AuditAction.DELETE_DOCUMENT, doc_pk)
        # Remove the file only once the record is gone for sure. A background OCR job still
        # reading it simply finds nothing to update.
        if file_name:
            transaction.on_commit(lambda: storage.delete(file_name))
        return Response(status=status.HTTP_204_NO_CONTENT)


class PatientVitalListCreateView(APIView):
    """
    GET  /api/patient/vitals/?type=bp  -> [vital] (oldest first)
    POST /api/patient/vitals/  {type, value, value_2, measured_at} -> vital
    """

    permission_classes = [IsPatient]

    def get(self, request):
        vitals = vitals_of(patient_profile_of(request.user), request.query_params.get("type"))
        return Response(VitalSerializer(vitals, many=True).data)

    def post(self, request):
        patient = patient_profile_of(request.user)
        serializer = VitalCreateSerializer(data=request.data, context={"patient": patient})
        serializer.is_valid(raise_exception=True)
        vital = serializer.save()
        return Response(VitalSerializer(vital).data, status=status.HTTP_201_CREATED)


class PatientDoctorView(APIView):
    """GET /api/patient/doctor/  -> the assigned doctor, or null while unassigned."""

    permission_classes = [IsPatient]

    def get(self, request):
        assignment = (
            CareAssignment.objects.filter(patient=patient_profile_of(request.user), status=AssignmentStatus.ACTIVE)
            .select_related("doctor", "doctor__user")
            .first()
        )
        return Response(doctor_card(assignment))


# --- Doctor: assigned patients ----------------------------------------------


def record_stats(patient_ids):
    """{patient pk: {document_count, last_upload, unverified_count}} in two grouped queries."""
    stats = {pk: {} for pk in patient_ids}
    if not patient_ids:
        return stats
    docs = (
        MedicalDocument.objects.filter(patient_id__in=patient_ids)
        .values("patient")
        .annotate(n=Count("pk"), last=Max("created_at"))
    )
    for row in docs:
        stats[row["patient"]].update(document_count=row["n"], last_upload=row["last"])
    unverified = (
        VitalReading.objects.filter(patient_id__in=patient_ids, verified=False)
        .values("patient")
        .annotate(n=Count("pk"))
    )
    for row in unverified:
        stats[row["patient"]]["unverified_count"] = row["n"]
    return stats


class DoctorPatientListView(APIView):
    """GET /api/doctor/patients/  -> every patient actively assigned to this doctor."""

    permission_classes = [IsDoctor]

    def get(self, request):
        assignments = list(active_assignments_of(request.user).order_by("-assigned_at"))
        stats = record_stats([a.patient_id for a in assignments])
        return Response([patient_row(a, stats[a.patient_id]) for a in assignments])


class DoctorPatientDetailView(APIView):
    """GET /api/doctor/patients/<user id>/"""

    permission_classes = [IsDoctor]

    def get(self, request, pk):
        assignment = assignment_or_404(request.user, pk)
        stats = record_stats([assignment.patient_id])
        return Response(patient_row(assignment, stats[assignment.patient_id]))


class DoctorPatientDocumentsView(APIView):
    """GET /api/doctor/patients/<user id>/documents/"""

    permission_classes = [IsDoctor]

    def get(self, request, pk):
        patient = assignment_or_404(request.user, pk).patient
        return Response(DocumentSerializer(documents_of(patient), many=True).data)


class DoctorPatientVitalsView(APIView):
    """GET /api/doctor/patients/<user id>/vitals/?type=bp"""

    permission_classes = [IsDoctor]

    def get(self, request, pk):
        patient = assignment_or_404(request.user, pk).patient
        vitals = vitals_of(patient, request.query_params.get("type"))
        return Response(VitalSerializer(vitals, many=True).data)


class DoctorDocumentListView(APIView):
    """
    GET /api/doctor/documents/?patient=<user id>&category=lab_report&status=done
    Newest uploads first across all of the doctor's patients (at most 200).
    """

    permission_classes = [IsDoctor]

    def get(self, request):
        qs = MedicalDocument.objects.filter(patient_id__in=assigned_patient_ids(request.user))

        patient = request.query_params.get("patient")
        if patient:
            qs = qs.filter(patient=assignment_or_404(request.user, patient).patient)
        category = request.query_params.get("category")
        if category in DocCategory.values:
            qs = qs.filter(doc_category=category)
        doc_status = request.query_params.get("status")
        if doc_status in ProcessingStatus.values:
            qs = qs.filter(processing_status=doc_status)

        docs = qs.select_related("patient", "patient__user").order_by("-created_at")[:DOCTOR_DOCUMENT_LIMIT]
        return Response(DocumentSerializer(docs, many=True, context={"with_patient": True}).data)


class DoctorVerifyVitalView(APIView):
    """POST /api/doctor/vitals/<id>/verify/  -> the vital, now verified."""

    permission_classes = [IsDoctor]

    def post(self, request, pk):
        if not is_object_id(pk):
            raise Http404
        vital = (
            VitalReading.objects.filter(pk=pk, patient_id__in=assigned_patient_ids(request.user))
            .select_related("patient")
            .first()
        )
        if vital is None:
            raise Http404("Reading not found.")
        if not vital.verified:
            vital.verified = True
            vital.verified_by = request.user
            vital.verified_at = timezone.now()
            vital.save(update_fields=["verified", "verified_by", "verified_at"])
        return Response(VitalSerializer(vital).data)


# --- The stored file ----------------------------------------------------------


class DocumentFileView(APIView):
    """
    GET /api/documents/<id>/file/  -> the original file, shown inline in the browser.
    Files are never served from a public /media/ URL: every download checks access here.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        doc = document_or_404(request.user, pk)
        try:
            handle = doc.file.open("rb")
        except FileNotFoundError:
            raise Http404("The file is missing from storage.")
        response = FileResponse(handle, content_type=content_type_for(doc), filename=doc.file_name)
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, no-store"
        return response


def document_or_404(user, pk):
    """The document if `user` may see it (its patient, or their assigned doctor). Same 404 for missing and forbidden."""
    if not is_object_id(pk):
        raise Http404
    doc = MedicalDocument.objects.filter(pk=pk).select_related("patient", "patient__user").first()
    if doc is None or not can_view_patient_records(user, doc.patient):
        raise Http404
    return doc


class DocumentDetailView(APIView):
    """GET /api/documents/<id>/  -> document with patient name and ocr_text"""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        doc = document_or_404(request.user, pk)
        return Response(DocumentSerializer(doc, context={"with_patient": True, "with_text": True}).data)


class DocumentReprocessView(APIView):
    """
    POST /api/documents/<id>/reprocess/  -> document (status "uploaded")
    Reads a processed or failed document again. 409 while it is still waiting or being read.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        doc = document_or_404(request.user, pk)
        if not reset_for_processing(doc.pk):
            return Response(
                {"detail": "This document is already being read."}, status=status.HTTP_409_CONFLICT
            )
        enqueue(doc.pk)
        doc.refresh_from_db()
        return Response(DocumentSerializer(doc, context={"with_patient": True}).data)
