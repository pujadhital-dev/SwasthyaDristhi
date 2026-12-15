"""
Account models, matching the SwasthyaDrishti MongoDB schema:

    users             email, password, full_name, phone, role, is_active, created_at
    doctor_profiles   user_id, nmc_number, specialty, qualification
    patient_profiles  user_id, patient_code, dob, gender, blood_group, allergies[],
                      chronic_conditions[], consent_given
    care_assignments  patient_id, doctor_id, assigned_by, status, assigned_at
    audit_logs        user_id, action, target_id, timestamp
"""
from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager
from django.db import models
from django.utils import timezone
from django_mongodb_backend.fields import ArrayField, ObjectIdField


class Role(models.TextChoices):
    ADMIN = "admin", "Super Admin"
    DOCTOR = "doctor", "Doctor"
    PATIENT = "patient", "Patient"


class Gender(models.TextChoices):
    MALE = "MALE", "Male"
    FEMALE = "FEMALE", "Female"
    OTHER = "OTHER", "Other"


class BloodGroup(models.TextChoices):
    A_POS = "A+", "A+"
    A_NEG = "A-", "A-"
    B_POS = "B+", "B+"
    B_NEG = "B-", "B-"
    AB_POS = "AB+", "AB+"
    AB_NEG = "AB-", "AB-"
    O_POS = "O+", "O+"
    O_NEG = "O-", "O-"


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra):
        if not email:
            raise ValueError("An email address is required.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("role", Role.PATIENT)
        return self._create_user(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        # `python manage.py createsuperuser` lands here: this is the Super Admin.
        extra["role"] = Role.ADMIN
        return self._create_user(email, password, **extra)


class User(AbstractBaseUser):
    """One account for every role; users log in with their email."""

    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20, blank=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.PATIENT)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        db_table = "users"

    def __str__(self):
        return f"{self.email} ({self.role})"

    @property
    def first_name(self):
        """Used in greetings and emails."""
        return self.full_name.split(" ", 1)[0] if self.full_name else ""


class DoctorProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="doctor_profile"
    )
    nmc_number = models.CharField(max_length=30, unique=True, help_text="Nepal Medical Council number")
    specialty = models.CharField(max_length=120, blank=True)
    qualification = models.CharField(max_length=150, blank=True)

    class Meta:
        db_table = "doctor_profiles"

    def __str__(self):
        return f"Doctor: {self.user.email}"


class PatientProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="patient_profile"
    )
    patient_code = models.CharField(max_length=20, unique=True, help_text="e.g. SD-2026-00123")
    dob = models.DateField()
    gender = models.CharField(max_length=10, choices=Gender.choices)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, blank=True)
    allergies = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    chronic_conditions = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    consent_given = models.BooleanField(default=False)

    class Meta:
        db_table = "patient_profiles"

    def __str__(self):
        return f"Patient {self.patient_code}: {self.user.email}"


class AssignmentStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    ENDED = "ended", "Ended"


class CareAssignment(models.Model):
    """Links a patient to the doctor who reviews their records. One active row per patient."""

    patient = models.ForeignKey(PatientProfile, on_delete=models.CASCADE, related_name="care_assignments")
    doctor = models.ForeignKey(DoctorProfile, on_delete=models.CASCADE, related_name="care_assignments")
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    status = models.CharField(max_length=10, choices=AssignmentStatus.choices, default=AssignmentStatus.ACTIVE)
    assigned_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "care_assignments"
        indexes = [
            models.Index(fields=["doctor", "status"], name="care_assign_doctor__idx"),
            models.Index(fields=["patient", "status"], name="care_assign_patient_idx"),
        ]

    def __str__(self):
        return f"{self.patient_id} -> {self.doctor_id} ({self.status})"


class AuditAction(models.TextChoices):
    LOGIN = "login", "Login"
    UPLOAD_DOCUMENT = "upload_document", "Upload document"
    DELETE_DOCUMENT = "delete_document", "Delete document"
    ASSIGN_PATIENT = "assign_patient", "Assign patient"
    APPROVE_PRESCRIPTION = "approve_prescription", "Approve prescription"


class AuditLog(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    action = models.CharField(max_length=30, choices=AuditAction.choices)
    target_id = ObjectIdField(null=True, blank=True)
    timestamp = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "audit_logs"
        indexes = [models.Index(fields=["user", "timestamp"], name="audit_logs_user_ts_idx")]

    def __str__(self):
        return f"{self.user_id} {self.action} @ {self.timestamp:%Y-%m-%d %H:%M}"

    @classmethod
    def record(cls, user, action, target_id=None):
        return cls.objects.create(user=user, action=action, target_id=target_id)


class OtpPurpose(models.TextChoices):
    REGISTER = "REGISTER", "Email verification"
    RESET_PASSWORD = "RESET_PASSWORD", "Password reset"


class EmailOTP(models.Model):
    """
    A one-time code sent by email.

    REGISTER: the sign-up form is kept in `payload` (password already hashed) and the
    account is only created once the code is verified, so unverified sign-ups never
    become users.
    RESET_PASSWORD: the code proves the person owns the account's email.
    """

    email = models.EmailField()
    purpose = models.CharField(max_length=20, choices=OtpPurpose.choices)
    code_hash = models.CharField(max_length=64)
    payload = models.JSONField(default=dict, blank=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "email_otps"
        indexes = [models.Index(fields=["email", "purpose"])]

    def __str__(self):
        return f"{self.purpose} code for {self.email}"
