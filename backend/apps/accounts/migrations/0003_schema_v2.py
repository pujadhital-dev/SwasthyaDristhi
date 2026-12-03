"""
Align the account collections with the SwasthyaDrishti schema (v2).

users:            first_name + last_name -> full_name, phone moved here from the profiles,
                  date_joined -> created_at, roles lower-case (SUPERADMIN -> admin),
                  is_staff / is_superuser / groups / user_permissions removed.
doctor_profiles:  license_number -> nmc_number (unique), specialization -> specialty,
                  + qualification.
patient_profiles: date_of_birth -> dob, + patient_code (unique), blood_group, allergies,
                  chronic_conditions, consent_given; assigned_doctor -> care_assignments.
New:              care_assignments, audit_logs.
"""
import django.db.models.deletion
import django.utils.timezone
import django_mongodb_backend.fields
from django.conf import settings
from django.db import migrations, models

ROLE_MAP = {"SUPERADMIN": "admin", "DOCTOR": "doctor", "PATIENT": "patient"}


def forwards(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    DoctorProfile = apps.get_model("accounts", "DoctorProfile")
    PatientProfile = apps.get_model("accounts", "PatientProfile")
    CareAssignment = apps.get_model("accounts", "CareAssignment")

    for user in User.objects.all():
        user.full_name = f"{user.first_name} {user.last_name}".strip() or user.email.split("@")[0]
        user.role = ROLE_MAP.get(user.role, user.role)
        user.save(update_fields=["full_name", "role"])

    for doc in DoctorProfile.objects.all():
        doc.nmc_number = (doc.license_number or "").strip() or f"PENDING-{doc.pk}"
        doc.specialty = doc.specialization or ""
        doc.save(update_fields=["nmc_number", "specialty"])
        if doc.phone:
            User.objects.filter(pk=doc.user_id).update(phone=doc.phone)

    counters = {}
    for patient in PatientProfile.objects.order_by("created_at"):
        year = patient.created_at.year
        counters[year] = counters.get(year, 0) + 1
        patient.patient_code = f"SD-{year}-{counters[year]:05d}"
        # They ticked the consent box to sign up.
        patient.consent_given = True
        patient.save(update_fields=["patient_code", "consent_given"])
        if patient.phone:
            User.objects.filter(pk=patient.user_id).update(phone=patient.phone)
        if patient.assigned_doctor_id:
            doctor = DoctorProfile.objects.filter(user_id=patient.assigned_doctor_id).first()
            if doctor:
                CareAssignment.objects.create(patient=patient, doctor=doctor, status="active")


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0002_emailotp"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # --- 1. Add the new fields (unique ones without the unique index for now) ----
        migrations.AddField("user", "full_name", models.CharField(default="", max_length=150), preserve_default=False),
        migrations.AddField("user", "phone", models.CharField(blank=True, default="", max_length=20)),
        migrations.RenameField("user", "date_joined", "created_at"),
        migrations.AlterField(
            "user",
            "role",
            models.CharField(
                choices=[("admin", "Super Admin"), ("doctor", "Doctor"), ("patient", "Patient")],
                default="patient",
                max_length=10,
            ),
        ),
        migrations.AddField("doctorprofile", "nmc_number", models.CharField(default="", max_length=30)),
        migrations.AddField("doctorprofile", "specialty", models.CharField(blank=True, default="", max_length=120)),
        migrations.AddField("doctorprofile", "qualification", models.CharField(blank=True, default="", max_length=150)),
        migrations.RenameField("patientprofile", "date_of_birth", "dob"),
        migrations.AddField("patientprofile", "patient_code", models.CharField(default="", max_length=20)),
        migrations.AddField(
            "patientprofile",
            "blood_group",
            models.CharField(
                blank=True,
                default="",
                max_length=3,
                choices=[
                    ("A+", "A+"), ("A-", "A-"), ("B+", "B+"), ("B-", "B-"),
                    ("AB+", "AB+"), ("AB-", "AB-"), ("O+", "O+"), ("O-", "O-"),
                ],
            ),
        ),
        migrations.AddField(
            "patientprofile",
            "allergies",
            django_mongodb_backend.fields.ArrayField(models.CharField(max_length=100), blank=True, default=list, size=None),
        ),
        migrations.AddField(
            "patientprofile",
            "chronic_conditions",
            django_mongodb_backend.fields.ArrayField(models.CharField(max_length=100), blank=True, default=list, size=None),
        ),
        migrations.AddField("patientprofile", "consent_given", models.BooleanField(default=False)),
        # --- 2. New collections ----------------------------------------------------
        migrations.CreateModel(
            name="CareAssignment",
            fields=[
                ("id", django_mongodb_backend.fields.ObjectIdAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("status", models.CharField(choices=[("active", "Active"), ("ended", "Ended")], default="active", max_length=10)),
                ("assigned_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("assigned_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("doctor", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="care_assignments", to="accounts.doctorprofile")),
                ("patient", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="care_assignments", to="accounts.patientprofile")),
            ],
            options={
                "db_table": "care_assignments",
                "indexes": [
                    models.Index(fields=["doctor", "status"], name="care_assign_doctor__idx"),
                    models.Index(fields=["patient", "status"], name="care_assign_patient_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="AuditLog",
            fields=[
                ("id", django_mongodb_backend.fields.ObjectIdAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("action", models.CharField(choices=[("login", "Login"), ("upload_document", "Upload document"), ("assign_patient", "Assign patient"), ("approve_prescription", "Approve prescription")], max_length=30)),
                ("target_id", django_mongodb_backend.fields.ObjectIdField(blank=True, null=True)),
                ("timestamp", models.DateTimeField(default=django.utils.timezone.now)),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "db_table": "audit_logs",
                "indexes": [models.Index(fields=["user", "timestamp"], name="audit_logs_user_ts_idx")],
            },
        ),
        # --- 3. Copy the old data into the new shape -------------------------------
        migrations.RunPython(forwards, migrations.RunPython.noop),
        # --- 4. Drop what the schema no longer has ---------------------------------
        migrations.RemoveField("user", "first_name"),
        migrations.RemoveField("user", "last_name"),
        migrations.RemoveField("user", "is_staff"),
        migrations.RemoveField("user", "is_superuser"),
        migrations.RemoveField("user", "groups"),
        migrations.RemoveField("user", "user_permissions"),
        migrations.RemoveField("doctorprofile", "phone"),
        migrations.RemoveField("doctorprofile", "specialization"),
        migrations.RemoveField("doctorprofile", "license_number"),
        migrations.RemoveField("doctorprofile", "created_at"),
        migrations.RemoveField("patientprofile", "phone"),
        migrations.RemoveField("patientprofile", "assigned_doctor"),
        migrations.RemoveField("patientprofile", "created_at"),
        # --- 5. Final constraints ----------------------------------------------------
        migrations.AlterField("user", "full_name", models.CharField(max_length=150)),
        migrations.AlterField("user", "phone", models.CharField(blank=True, max_length=20)),
        migrations.AlterField(
            "doctorprofile",
            "nmc_number",
            models.CharField(help_text="Nepal Medical Council number", max_length=30, unique=True),
        ),
        migrations.AlterField("doctorprofile", "specialty", models.CharField(blank=True, max_length=120)),
        migrations.AlterField("doctorprofile", "qualification", models.CharField(blank=True, max_length=150)),
        migrations.AlterField(
            "patientprofile",
            "patient_code",
            models.CharField(help_text="e.g. SD-2026-00123", max_length=20, unique=True),
        ),
        migrations.AlterField(
            "patientprofile",
            "blood_group",
            models.CharField(
                blank=True,
                max_length=3,
                choices=[
                    ("A+", "A+"), ("A-", "A-"), ("B+", "B+"), ("B-", "B-"),
                    ("AB+", "AB+"), ("AB-", "AB-"), ("O+", "O+"), ("O-", "O-"),
                ],
            ),
        ),
    ]
