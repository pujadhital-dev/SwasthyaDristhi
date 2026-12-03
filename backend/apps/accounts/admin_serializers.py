"""Serializers for the Super Admin dashboard (/api/admin/...)."""
from datetime import date

from bson import ObjectId
from rest_framework import serializers

from .models import AssignmentStatus, CareAssignment, Role, User
from .serializers import clean_name, clean_nmc, clean_phone


def is_object_id(value):
    return ObjectId.is_valid(str(value))


def age_from(dob):
    if not dob:
        return None
    today = date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def doctor_summary(doctor_profile):
    """Short doctor shape used inside patient rows. Ids are the doctor's *user* id."""
    if doctor_profile is None:
        return None
    user = doctor_profile.user
    return {
        "id": str(user.pk),
        "name": user.full_name,
        "email": user.email,
        "specialty": doctor_profile.specialty,
        "is_active": user.is_active,
    }


def active_assignments_for(profiles):
    """{patient_profile pk: active CareAssignment} for the given profiles, in one query."""
    ids = [p.pk for p in profiles]
    if not ids:
        return {}
    rows = CareAssignment.objects.filter(patient_id__in=ids, status=AssignmentStatus.ACTIVE).select_related(
        "doctor", "doctor__user"
    )
    return {row.patient_id: row for row in rows}


class AdminPatientSerializer(serializers.Serializer):
    """
    Read shape of a patient row, built from a PatientProfile.
    Pass context={"assignments": active_assignments_for(profiles)} to avoid one query per row.
    """

    def to_representation(self, profile):
        user = profile.user
        assignments = self.context.get("assignments")
        if assignments is None:
            assignments = active_assignments_for([profile])
        assignment = assignments.get(profile.pk)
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
            "consent_given": profile.consent_given,
            "is_active": user.is_active,
            "created_at": user.created_at.isoformat(),
            "last_login": user.last_login.isoformat() if user.last_login else None,
            "assigned_doctor": doctor_summary(assignment.doctor) if assignment else None,
            "assigned_at": assignment.assigned_at.isoformat() if assignment else None,
        }


class AdminPatientUpdateSerializer(serializers.Serializer):
    assigned_doctor = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    is_active = serializers.BooleanField(required=False)

    def validate_assigned_doctor(self, value):
        """Doctor user id in, DoctorProfile out (or None to remove the assignment)."""
        if not value:
            return None
        doctor = (
            User.objects.filter(pk=value, role=Role.DOCTOR).select_related("doctor_profile").first()
            if is_object_id(value)
            else None
        )
        profile = getattr(doctor, "doctor_profile", None) if doctor else None
        if profile is None:
            raise serializers.ValidationError("Doctor not found.")
        if not doctor.is_active:
            raise serializers.ValidationError("This doctor's account is deactivated.")
        return profile


class AdminDoctorUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    nmc_number = serializers.CharField(max_length=30, required=False)
    specialty = serializers.CharField(max_length=120, required=False, allow_blank=True)
    qualification = serializers.CharField(max_length=150, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)

    def validate_full_name(self, value):
        return clean_name(value)

    def validate_phone(self, value):
        return clean_phone(value, required=False)

    def validate_nmc_number(self, value):
        return clean_nmc(value, exclude_user=self.context.get("doctor"))
