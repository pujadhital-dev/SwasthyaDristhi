import re

from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from .models import AuditLog, CareAssignment, PatientProfile, Role, User

PASSWORD = "Strong-pass-123"

REGISTER = {
    "full_name": "  Ram   Bahadur Sharma ",
    "email": "Ram@Example.com",
    "phone": "98-1234-5678",
    "dob": "1990-05-04",
    "gender": "MALE",
    "blood_group": "O+",
    "allergies": ["Penicillin", " penicillin ", ""],
    "chronic_conditions": ["Type 2 diabetes"],
    "consent_given": True,
    "password": PASSWORD,
}


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class AuthFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def register_and_verify(self, **overrides):
        res = self.client.post("/api/auth/register/", {**REGISTER, **overrides}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        code = re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)
        res = self.client.post("/api/auth/register/verify/", {"email": res.data["email"], "code": code}, format="json")
        self.assertEqual(res.status_code, 201, res.data)

    def test_register_creates_patient_matching_schema(self):
        self.register_and_verify()
        user = User.objects.get(email="ram@example.com")
        self.assertEqual(user.full_name, "Ram Bahadur Sharma")
        self.assertEqual(user.phone, "9812345678")
        self.assertEqual(user.role, Role.PATIENT)
        p = user.patient_profile
        self.assertRegex(p.patient_code, r"^SD-\d{4}-00001$")
        self.assertEqual(p.blood_group, "O+")
        self.assertEqual(p.allergies, ["Penicillin"])
        self.assertEqual(p.chronic_conditions, ["Type 2 diabetes"])
        self.assertTrue(p.consent_given)

        self.register_and_verify(email="sita@example.com", phone="9800000000")
        self.assertRegex(PatientProfile.objects.get(user__email="sita@example.com").patient_code, r"-00002$")

    def test_register_requires_consent(self):
        res = self.client.post("/api/auth/register/", {**REGISTER, "consent_given": False}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("consent_given", res.data)

    def test_login_returns_jwt_and_me_works(self):
        self.register_and_verify()
        res = self.client.post("/api/auth/login/", {"email": "ram@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["user"]["role"], "patient")
        self.assertEqual(res.data["user"]["profile"]["blood_group"], "O+")
        claims = AccessToken(res.data["access"])
        self.assertEqual(claims["role"], "patient")
        self.assertEqual(claims["full_name"], "Ram Bahadur Sharma")
        self.assertTrue(AuditLog.objects.filter(action="login").exists())

        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertRegex(me.data["profile"]["patient_code"], r"^SD-")

        refreshed = self.client.post("/api/auth/refresh/", {"refresh": res.data["refresh"]}, format="json")
        self.assertEqual(refreshed.status_code, 200)
        self.assertIn("access", refreshed.data)

    def test_wrong_password(self):
        self.register_and_verify()
        res = self.client.post("/api/auth/login/", {"email": "ram@example.com", "password": "nope"}, format="json")
        self.assertEqual(res.status_code, 401)


class AdminDoctorTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("admin@example.com", PASSWORD, full_name="Super Admin")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def create_doctor(self, **overrides):
        body = {
            "full_name": "Sita Koirala",
            "email": "sita@clinic.com",
            "phone": "9811111111",
            "nmc_number": "nmc-1234",
            "specialty": "Cardiology",
            "qualification": "MBBS, MD",
            "password": PASSWORD,
            **overrides,
        }
        return self.client.post("/api/admin/doctors/", body, format="json")

    def test_create_doctor_and_unique_nmc(self):
        res = self.create_doctor()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["nmc_number"], "NMC-1234")
        self.assertEqual(res.data["qualification"], "MBBS, MD")
        doctor = User.objects.get(email="sita@clinic.com")
        self.assertEqual(doctor.role, Role.DOCTOR)
        self.assertEqual(doctor.phone, "9811111111")

        dup = self.create_doctor(email="other@clinic.com", nmc_number="NMC-1234")
        self.assertEqual(dup.status_code, 400)
        self.assertIn("nmc_number", dup.data)

        missing = self.create_doctor(email="x@clinic.com", nmc_number="")
        self.assertEqual(missing.status_code, 400)

    def test_doctor_cannot_use_admin_api(self):
        self.create_doctor()
        doctor = User.objects.get(email="sita@clinic.com")
        self.client.force_authenticate(doctor)
        self.assertEqual(self.client.get("/api/admin/stats/").status_code, 403)

    def test_assign_patient_uses_care_assignments(self):
        doctor_id = self.create_doctor().data["id"]
        other_id = self.create_doctor(email="b@clinic.com", nmc_number="NMC-2").data["id"]
        patient = User.objects.create_user("p@example.com", PASSWORD, full_name="Hari Thapa")
        PatientProfile.objects.create(user=patient, patient_code="SD-2026-00009", dob="2000-01-01", gender="MALE")

        res = self.client.patch(f"/api/admin/patients/{patient.pk}/", {"assigned_doctor": doctor_id}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["assigned_doctor"]["id"], doctor_id)

        res = self.client.patch(f"/api/admin/patients/{patient.pk}/", {"assigned_doctor": other_id}, format="json")
        self.assertEqual(res.data["assigned_doctor"]["id"], other_id)
        self.assertEqual(CareAssignment.objects.filter(status="active").count(), 1)
        self.assertEqual(CareAssignment.objects.filter(status="ended").count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="assign_patient").count(), 2)

        listed = self.client.get("/api/admin/patients/", {"doctor": other_id})
        self.assertEqual(listed.data["count"], 1)
        self.assertEqual(self.client.get("/api/admin/patients/", {"doctor": "unassigned"}).data["count"], 0)

        stats = self.client.get("/api/admin/stats/").data
        self.assertEqual(stats["patients"]["unassigned"], 0)
        self.assertEqual(stats["doctor_workload"][0]["patient_count"], 1)

        res = self.client.patch(f"/api/admin/patients/{patient.pk}/", {"assigned_doctor": None}, format="json")
        self.assertIsNone(res.data["assigned_doctor"])
        self.assertEqual(self.client.get("/api/admin/patients/", {"doctor": "unassigned"}).data["count"], 1)
