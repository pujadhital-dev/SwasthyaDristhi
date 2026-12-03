"""Super Admin dashboard API: overview stats, patient management, doctor management."""
from datetime import timedelta

from django.db.models import Count, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from .admin_serializers import (
    AdminDoctorUpdateSerializer,
    AdminPatientSerializer,
    AdminPatientUpdateSerializer,
    active_assignments_for,
    is_object_id,
)
from .models import (
    AssignmentStatus,
    AuditAction,
    AuditLog,
    CareAssignment,
    DoctorProfile,
    PatientProfile,
    Role,
    User,
)
from .permissions import IsSuperAdmin
from .serializers import DoctorSerializer


class AdminPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 100


def patient_counts_by_doctor():
    """{DoctorProfile pk: number of patients actively assigned}"""
    rows = (
        CareAssignment.objects.filter(status=AssignmentStatus.ACTIVE)
        .values("doctor")
        .annotate(n=Count("pk"))
    )
    return {row["doctor"]: row["n"] for row in rows}


def assigned_patient_ids(doctor_user_id=None):
    """PatientProfile pks with an active assignment (optionally to one doctor)."""
    qs = CareAssignment.objects.filter(status=AssignmentStatus.ACTIVE)
    if doctor_user_id is not None:
        qs = qs.filter(doctor__user_id=doctor_user_id)
    return list(qs.values_list("patient_id", flat=True))


def get_user_or_404(pk, role):
    if not is_object_id(pk):
        raise Http404
    return get_object_or_404(User, pk=pk, role=role)


def doctor_row(user, counts):
    profile = getattr(user, "doctor_profile", None)
    return {
        "id": str(user.pk),
        "name": user.full_name,
        "specialty": profile.specialty if profile else "",
        "is_active": user.is_active,
        "patient_count": counts.get(profile and profile.pk, 0),
    }


# --- Overview ---------------------------------------------------------------


class AdminStatsView(APIView):
    """GET /api/admin/stats/"""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        week_ago = timezone.now() - timedelta(days=7)
        patients = User.objects.filter(role=Role.PATIENT)
        doctors = User.objects.filter(role=Role.DOCTOR)

        counts = patient_counts_by_doctor()
        workload = sorted(
            (doctor_row(d, counts) for d in doctors.select_related("doctor_profile")),
            key=lambda row: -row["patient_count"],
        )

        recent = list(PatientProfile.objects.select_related("user").order_by("-user__created_at")[:6])
        unassigned = (
            PatientProfile.objects.filter(user__is_active=True).exclude(pk__in=assigned_patient_ids()).count()
        )

        return Response(
            {
                "patients": {
                    "total": patients.count(),
                    "active": patients.filter(is_active=True).count(),
                    "new_this_week": patients.filter(created_at__gte=week_ago).count(),
                    "unassigned": unassigned,
                },
                "doctors": {
                    "total": doctors.count(),
                    "active": doctors.filter(is_active=True).count(),
                },
                "doctor_workload": workload[:6],
                "recent_patients": AdminPatientSerializer(
                    recent, many=True, context={"assignments": active_assignments_for(recent)}
                ).data,
            }
        )


# --- Patients ---------------------------------------------------------------


class AdminPatientListView(generics.ListAPIView):
    """GET /api/admin/patients/?search=&doctor=<doctor user id|unassigned>&status=<active|inactive>"""

    permission_classes = [IsSuperAdmin]
    serializer_class = AdminPatientSerializer
    pagination_class = AdminPagination

    def get_queryset(self):
        qs = PatientProfile.objects.select_related("user").order_by("-user__created_at")
        params = self.request.query_params

        search = params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(user__full_name__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__phone__icontains=search)
                | Q(patient_code__icontains=search)
            )

        doctor = params.get("doctor", "")
        if doctor == "unassigned":
            qs = qs.exclude(pk__in=assigned_patient_ids())
        elif doctor and is_object_id(doctor):
            qs = qs.filter(pk__in=assigned_patient_ids(doctor))

        status_filter = params.get("status", "")
        if status_filter in ("active", "inactive"):
            qs = qs.filter(user__is_active=status_filter == "active")

        return qs

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.filter_queryset(self.get_queryset()))
        rows = list(page)
        data = AdminPatientSerializer(rows, many=True, context={"assignments": active_assignments_for(rows)}).data
        return self.get_paginated_response(data)


class AdminPatientDetailView(APIView):
    """GET / PATCH /api/admin/patients/<user id>/  {assigned_doctor?, is_active?}"""

    permission_classes = [IsSuperAdmin]

    def get_profile(self, pk):
        user = get_user_or_404(pk, Role.PATIENT)
        return get_object_or_404(PatientProfile.objects.select_related("user"), user=user)

    def get(self, request, pk):
        return Response(AdminPatientSerializer(self.get_profile(pk)).data)

    def patch(self, request, pk):
        profile = self.get_profile(pk)
        serializer = AdminPatientUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if "assigned_doctor" in data:
            new_doctor = data["assigned_doctor"]
            current = CareAssignment.objects.filter(patient=profile, status=AssignmentStatus.ACTIVE)
            if not (new_doctor and current.filter(doctor=new_doctor).exists()):
                # End the old assignment (kept as history), then start the new one.
                current.update(status=AssignmentStatus.ENDED)
                if new_doctor:
                    CareAssignment.objects.create(patient=profile, doctor=new_doctor, assigned_by=request.user)
                AuditLog.record(request.user, AuditAction.ASSIGN_PATIENT, profile.pk)

        if "is_active" in data:
            profile.user.is_active = data["is_active"]
            profile.user.save(update_fields=["is_active"])

        return Response(AdminPatientSerializer(self.get_profile(pk)).data)


# --- Doctors ----------------------------------------------------------------


class AdminDoctorListCreateView(generics.ListCreateAPIView):
    """GET /api/admin/doctors/?search=&status=  |  POST to create a doctor."""

    permission_classes = [IsSuperAdmin]
    serializer_class = DoctorSerializer
    pagination_class = AdminPagination

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["patient_counts"] = patient_counts_by_doctor()
        return context

    def get_queryset(self):
        qs = User.objects.filter(role=Role.DOCTOR).select_related("doctor_profile").order_by("-created_at")
        params = self.request.query_params

        search = params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(doctor_profile__specialty__icontains=search)
                | Q(doctor_profile__nmc_number__icontains=search)
            )

        status_filter = params.get("status", "")
        if status_filter in ("active", "inactive"):
            qs = qs.filter(is_active=status_filter == "active")

        return qs


class AdminDoctorOptionsView(APIView):
    """GET /api/admin/doctors/options/ -> active doctors for the 'assign doctor' picker."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        counts = patient_counts_by_doctor()
        doctors = (
            User.objects.filter(role=Role.DOCTOR, is_active=True)
            .select_related("doctor_profile")
            .order_by("full_name")
        )
        return Response([doctor_row(d, counts) for d in doctors])


class AdminDoctorDetailView(APIView):
    """GET / PATCH /api/admin/doctors/<user id>/"""

    permission_classes = [IsSuperAdmin]

    def serialize(self, user):
        return DoctorSerializer(user, context={"patient_counts": patient_counts_by_doctor()}).data

    def get(self, request, pk):
        return Response(self.serialize(get_user_or_404(pk, Role.DOCTOR)))

    def patch(self, request, pk):
        user = get_user_or_404(pk, Role.DOCTOR)
        serializer = AdminDoctorUpdateSerializer(data=request.data, partial=True, context={"doctor": user})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user_fields = [f for f in ("full_name", "phone", "is_active") if f in data]
        for field in user_fields:
            setattr(user, field, data[field])
        if user_fields:
            user.save(update_fields=user_fields)

        profile_fields = [f for f in ("nmc_number", "specialty", "qualification") if f in data]
        if profile_fields:
            profile = DoctorProfile.objects.filter(user=user).first()
            if profile is None:
                profile = DoctorProfile(user=user, nmc_number=data.get("nmc_number") or f"PENDING-{user.pk}")
            for field in profile_fields:
                setattr(profile, field, data[field])
            profile.save()

        user = User.objects.select_related("doctor_profile").get(pk=user.pk)
        return Response(self.serialize(user))
