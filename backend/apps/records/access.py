"""
Who may see which records.

    Patient  -> only their own documents and vitals.
    Doctor   -> only patients with an ACTIVE care assignment to them.
    Admin    -> manages accounts, but does not read medical records.

Patients are addressed by their *user* id in URLs, like in the admin API.
"""
from bson import ObjectId
from django.http import Http404

from apps.accounts.models import AssignmentStatus, CareAssignment, PatientProfile, Role


def is_object_id(value):
    return ObjectId.is_valid(str(value))


def patient_profile_of(user):
    """The logged-in patient's profile (404 if the account has none)."""
    profile = PatientProfile.objects.filter(user=user).first()
    if profile is None:
        raise Http404("No patient profile for this account.")
    return profile


def active_assignments_of(doctor_user):
    """Active CareAssignments of a doctor, with patient and patient user loaded."""
    return CareAssignment.objects.filter(
        doctor__user=doctor_user, status=AssignmentStatus.ACTIVE
    ).select_related("patient", "patient__user")


def assigned_patient_ids(doctor_user):
    """PatientProfile pks the doctor may read."""
    return list(active_assignments_of(doctor_user).values_list("patient_id", flat=True))


def assignment_or_404(doctor_user, patient_user_id):
    """
    The active assignment linking this doctor to the patient with this *user* id.
    Answers 404 (not 403) for unassigned patients, so a doctor cannot probe which ids exist.
    """
    if not is_object_id(patient_user_id):
        raise Http404
    assignment = active_assignments_of(doctor_user).filter(patient__user_id=ObjectId(patient_user_id)).first()
    if assignment is None:
        raise Http404("This patient is not assigned to you.")
    return assignment


def can_view_patient_records(user, patient_profile):
    """True for the patient themselves and for their actively assigned doctor."""
    if user.role == Role.PATIENT:
        return patient_profile.user_id == user.pk
    if user.role == Role.DOCTOR:
        return CareAssignment.objects.filter(
            patient=patient_profile, doctor__user=user, status=AssignmentStatus.ACTIVE
        ).exists()
    return False
