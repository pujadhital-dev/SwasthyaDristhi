import re
from datetime import date

from django.contrib.auth import authenticate
from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.db import IntegrityError
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from .models import BloodGroup, DoctorProfile, Gender, PatientProfile, Role, User

NEPAL_MOBILE_RE = re.compile(r"^(\+977)?9\d{9}$")
PATIENT_CODE_RE = re.compile(r"^SD-(\d{4})-(\d+)$")


def clean_phone(value, required=True):
    phone = re.sub(r"[\s-]", "", value or "")
    if not phone:
        if required:
            raise serializers.ValidationError("Phone number is required.")
        return ""
    if not NEPAL_MOBILE_RE.match(phone):
        raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
    return phone


def clean_name(value):
    name = " ".join((value or "").split())
    if len(name) < 2:
        raise serializers.ValidationError("Enter your full name.")
    return name


def clean_list(values):
    """Trim, drop blanks and duplicates (case-insensitive), keep order."""
    seen, out = set(), []
    for item in values or []:
        item = " ".join(str(item).split())
        if item and item.lower() not in seen:
            seen.add(item.lower())
            out.append(item)
    return out


def check_new_password(password, **user_fields):
    """Run Django's password validators against an unsaved user."""
    try:
        validate_password(password, user=User(**user_fields))
    except Exception as exc:  # django.core.exceptions.ValidationError
        raise serializers.ValidationError({"password": list(exc.messages)})


def tokens_for(user):
    """JWT pair. The access token also carries role and name so clients can route without a lookup."""
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["full_name"] = user.full_name
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def profile_summary(user):
    if user.role == Role.DOCTOR:
        p = getattr(user, "doctor_profile", None)
        return p and {"nmc_number": p.nmc_number, "specialty": p.specialty, "qualification": p.qualification}
    if user.role == Role.PATIENT:
        p = getattr(user, "patient_profile", None)
        return p and {
            "patient_code": p.patient_code,
            "dob": p.dob.isoformat() if p.dob else None,
            "gender": p.gender,
            "blood_group": p.blood_group,
            "allergies": p.allergies,
            "chronic_conditions": p.chronic_conditions,
            "consent_given": p.consent_given,
        }
    return None


class UserSerializer(serializers.ModelSerializer):
    # MongoDB ids are ObjectIds; send them to the frontend as strings.
    id = serializers.CharField(source="pk", read_only=True)
    profile = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "phone", "role", "created_at", "profile"]
        read_only_fields = fields

    def get_profile(self, user):
        return profile_summary(user)


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = authenticate(
            request=self.context.get("request"),
            email=attrs["email"].strip().lower(),
            password=attrs["password"],
        )
        # Same message for wrong email, wrong password and disabled accounts,
        # so the form never reveals which emails are registered.
        if user is None:
            raise serializers.ValidationError({"detail": "Invalid email or password."})
        attrs["user"] = user
        return attrs


class PatientRegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=20)
    dob = serializers.DateField()
    gender = serializers.ChoiceField(choices=Gender.choices)
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices, required=False, allow_blank=True)
    allergies = serializers.ListField(
        child=serializers.CharField(max_length=100, allow_blank=True), required=False, max_length=30
    )
    chronic_conditions = serializers.ListField(
        child=serializers.CharField(max_length=100, allow_blank=True), required=False, max_length=30
    )
    consent_given = serializers.BooleanField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_full_name(self, value):
        return clean_name(value)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_phone(self, value):
        return clean_phone(value)

    def validate_dob(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Date of birth cannot be in the future.")
        if value.year < 1900:
            raise serializers.ValidationError("Enter a valid date of birth.")
        return value

    def validate_consent_given(self, value):
        if not value:
            raise serializers.ValidationError("You must give consent to create an account.")
        return value

    def validate(self, attrs):
        check_new_password(attrs["password"], email=attrs["email"], full_name=attrs["full_name"])
        return attrs

    def to_pending_payload(self):
        """Sign-up data kept with the email code until it is verified (password hashed)."""
        data = self.validated_data
        return {
            "full_name": data["full_name"],
            "phone": data["phone"],
            "dob": data["dob"].isoformat(),
            "gender": data["gender"],
            "blood_group": data.get("blood_group", ""),
            "allergies": clean_list(data.get("allergies")),
            "chronic_conditions": clean_list(data.get("chronic_conditions")),
            "consent_given": True,
            "password_hash": make_password(data["password"]),
        }


def next_patient_code(year=None):
    """Next free code for the year, e.g. SD-2026-00124."""
    year = year or timezone.localdate().year
    prefix = f"SD-{year}-"
    last = (
        PatientProfile.objects.filter(patient_code__startswith=prefix)
        .order_by("-patient_code")
        .values_list("patient_code", flat=True)
        .first()
    )
    match = PATIENT_CODE_RE.match(last or "")
    number = int(match.group(2)) + 1 if match else 1
    return f"{prefix}{number:05d}"


def create_patient_from_payload(email, payload):
    """Create the patient user and profile once their email is verified."""
    user = User(email=email, full_name=payload["full_name"], phone=payload.get("phone", ""), role=Role.PATIENT)
    user.password = payload["password_hash"]
    user.save()
    try:
        for _ in range(5):  # two sign-ups in the same instant may pick the same code
            try:
                PatientProfile.objects.create(
                    user=user,
                    patient_code=next_patient_code(),
                    dob=date.fromisoformat(payload["dob"]),
                    gender=payload["gender"],
                    blood_group=payload.get("blood_group", ""),
                    allergies=payload.get("allergies", []),
                    chronic_conditions=payload.get("chronic_conditions", []),
                    consent_given=payload.get("consent_given", False),
                )
                break
            except IntegrityError:
                continue
        else:
            raise IntegrityError("Could not allocate a patient code.")
    except Exception:
        # No multi-document transaction on a standalone MongoDB, so undo by hand.
        user.delete()
        raise
    return user


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        return value.strip().lower()


class EmailCodeSerializer(EmailSerializer):
    code = serializers.RegexField(r"^\s*\d{6}\s*$", error_messages={"invalid": "Enter the 6-digit code."})


class PasswordResetSerializer(serializers.Serializer):
    reset_token = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)


def clean_nmc(value, exclude_user=None):
    nmc = (value or "").strip().upper()
    if not nmc:
        raise serializers.ValidationError("NMC number is required.")
    if not re.fullmatch(r"[A-Z0-9-]{2,30}", nmc):
        raise serializers.ValidationError("Use only letters, numbers and dashes.")
    qs = DoctorProfile.objects.filter(nmc_number=nmc)
    if exclude_user is not None:
        qs = qs.exclude(user=exclude_user)
    if qs.exists():
        raise serializers.ValidationError("Another doctor already has this NMC number.")
    return nmc


class DoctorSerializer(serializers.Serializer):
    """Used by the Super Admin to list and create doctor accounts."""

    id = serializers.CharField(source="pk", read_only=True)
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    nmc_number = serializers.CharField(source="doctor_profile.nmc_number", max_length=30)
    specialty = serializers.CharField(
        source="doctor_profile.specialty", max_length=120, required=False, allow_blank=True
    )
    qualification = serializers.CharField(
        source="doctor_profile.qualification", max_length=150, required=False, allow_blank=True
    )
    is_active = serializers.BooleanField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    patient_count = serializers.SerializerMethodField()

    def get_patient_count(self, user):
        profile = getattr(user, "doctor_profile", None)
        return self.context.get("patient_counts", {}).get(profile and profile.pk, 0)

    def validate_full_name(self, value):
        return clean_name(value)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_phone(self, value):
        return clean_phone(value, required=False)

    def validate_nmc_number(self, value):
        return clean_nmc(value)

    def validate(self, attrs):
        check_new_password(attrs["password"], email=attrs["email"], full_name=attrs["full_name"])
        return attrs

    def create(self, data):
        profile = data.pop("doctor_profile", {})
        user = User.objects.create_user(
            email=data["email"],
            password=data["password"],
            full_name=data["full_name"],
            phone=data.get("phone", ""),
            role=Role.DOCTOR,
        )
        try:
            DoctorProfile.objects.create(user=user, **profile)
        except Exception:
            user.delete()
            raise
        return user
