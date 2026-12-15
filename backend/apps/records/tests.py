import shutil
import tempfile
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import AuditLog, CareAssignment, DoctorProfile, PatientProfile, Role, User

from .models import MedicalDocument, VitalReading, VitalSource

PASSWORD = "Strong-pass-123"
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32

TEMP_MEDIA = tempfile.mkdtemp()


def make_patient(email, code):
    user = User.objects.create_user(email, PASSWORD, full_name=f"Patient {code}")
    PatientProfile.objects.create(user=user, patient_code=code, dob="1970-01-01", gender="MALE")
    return user


def make_doctor(email, nmc):
    user = User.objects.create_user(email, PASSWORD, full_name=f"Doctor {nmc}", role=Role.DOCTOR)
    DoctorProfile.objects.create(user=user, nmc_number=nmc, specialty="Medicine")
    return user


@override_settings(MEDIA_ROOT=TEMP_MEDIA, DOCUMENT_PROCESSING_ENABLED=False)
class RecordsTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.client = APIClient()
        self.ram = make_patient("ram@example.com", "SD-2026-00001")
        self.sita = make_patient("sita@example.com", "SD-2026-00002")
        self.doctor = make_doctor("doc@clinic.com", "NMC-1")
        self.other_doctor = make_doctor("other@clinic.com", "NMC-2")
        CareAssignment.objects.create(patient=self.ram.patient_profile, doctor=self.doctor.doctor_profile)

    def upload(self, name="report.pdf", content=PDF, **fields):
        body = {
            "file": SimpleUploadedFile(name, content),
            "doc_category": "lab_report",
            "document_date": timezone.localdate().isoformat(),
            **fields,
        }
        return self.client.post("/api/patient/documents/", body, format="multipart")

    # --- Patient: documents ---------------------------------------------------

    def test_patient_uploads_and_lists_own_documents(self):
        self.client.force_authenticate(self.ram)
        res = self.upload(name="../../HbA1c Dec.pdf")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["file_name"], "HbA1c Dec.pdf")
        self.assertEqual(res.data["file_type"], "pdf")
        self.assertEqual(res.data["processing_status"], "uploaded")
        self.assertEqual(res.data["patient_id"], str(self.ram.pk))

        doc = MedicalDocument.objects.get()
        self.assertTrue(doc.file.name.startswith("documents/SD-2026-00001/"))
        self.assertNotIn("HbA1c", doc.file.name)  # stored under a random name
        self.assertEqual(doc.uploaded_by, self.ram)
        self.assertTrue(AuditLog.objects.filter(action="upload_document", target_id=doc.pk).exists())

        self.assertEqual(len(self.client.get("/api/patient/documents/").data), 1)
        self.client.force_authenticate(self.sita)
        self.assertEqual(self.client.get("/api/patient/documents/").data, [])

    def test_upload_rejects_bad_files(self):
        self.client.force_authenticate(self.ram)
        self.assertIn("file", self.upload(name="virus.exe").data)
        self.assertIn("file", self.upload(name="fake.pdf", content=b"<html>hi</html>").data)
        self.assertIn("file", self.upload(name="empty.txt", content=b"").data)
        self.assertIn("file", self.upload(name="bin.txt", content=b"abc\x00def").data)
        future = (timezone.localdate() + timedelta(days=2)).isoformat()
        self.assertIn("document_date", self.upload(document_date=future).data)
        self.assertEqual(MedicalDocument.objects.count(), 0)

        self.assertEqual(self.upload(name="xray.png", content=PNG, doc_category="chest_xray").status_code, 201)
        self.assertEqual(self.upload(name="note.txt", content="BP 140/90 नमस्ते".encode()).status_code, 201)

    def test_doctor_cannot_use_patient_endpoints(self):
        self.client.force_authenticate(self.doctor)
        self.assertEqual(self.client.get("/api/patient/documents/").status_code, 403)

    # --- Patient: vitals ----------------------------------------------------------

    def test_patient_adds_vitals_with_validation(self):
        self.client.force_authenticate(self.ram)
        today = timezone.localdate().isoformat()
        post = lambda body: self.client.post("/api/patient/vitals/", {"measured_at": today, **body}, format="json")

        res = post({"type": "bp", "value": 140, "value_2": 90})
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual((res.data["value"], res.data["value_2"], res.data["unit"]), (140, 90, "mmHg"))
        self.assertEqual(res.data["source"], "manual")
        self.assertTrue(res.data["verified"])

        self.assertIn("value_2", post({"type": "bp", "value": 120}).data)
        self.assertIn("value_2", post({"type": "bp", "value": 80, "value_2": 90}).data)
        self.assertIn("value", post({"type": "spo2", "value": 120}).data)
        self.assertEqual(post({"type": "hba1c", "value": 7.4, "value_2": 5}).data["value_2"], None)

        listed = self.client.get("/api/patient/vitals/", {"type": "bp"}).data
        self.assertEqual(len(listed), 1)
        self.assertEqual(self.client.get("/api/patient/vitals/", {"type": "nope"}).status_code, 404)

    def test_patient_sees_assigned_doctor(self):
        self.client.force_authenticate(self.ram)
        res = self.client.get("/api/patient/doctor/")
        self.assertEqual(res.data["full_name"], "Doctor NMC-1")
        self.assertEqual(res.data["nmc_number"], "NMC-1")
        self.client.force_authenticate(self.sita)
        self.assertIsNone(self.client.get("/api/patient/doctor/").data)

    # --- Doctor access ------------------------------------------------------------

    def test_doctor_reads_only_assigned_patients(self):
        self.client.force_authenticate(self.ram)
        self.upload()
        self.client.force_authenticate(self.sita)
        self.upload()

        self.client.force_authenticate(self.doctor)
        patients = self.client.get("/api/doctor/patients/").data
        self.assertEqual([p["id"] for p in patients], [str(self.ram.pk)])
        self.assertEqual(patients[0]["document_count"], 1)
        self.assertIsNotNone(patients[0]["last_upload"])

        self.assertEqual(self.client.get(f"/api/doctor/patients/{self.ram.pk}/documents/").status_code, 200)
        self.assertEqual(self.client.get(f"/api/doctor/patients/{self.sita.pk}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/doctor/patients/{self.sita.pk}/documents/").status_code, 404)
        self.assertEqual(self.client.get("/api/doctor/patients/not-an-id/").status_code, 404)

        docs = self.client.get("/api/doctor/documents/").data
        self.assertEqual(len(docs), 1)
        self.assertEqual(docs[0]["patient_name"], "Patient SD-2026-00001")
        self.assertEqual(self.client.get("/api/doctor/documents/", {"patient": str(self.sita.pk)}).status_code, 404)

        self.client.force_authenticate(self.other_doctor)
        self.assertEqual(self.client.get("/api/doctor/patients/").data, [])
        self.assertEqual(self.client.get(f"/api/doctor/patients/{self.ram.pk}/").status_code, 404)

    def test_ended_assignment_removes_access(self):
        CareAssignment.objects.update(status="ended")
        self.client.force_authenticate(self.doctor)
        self.assertEqual(self.client.get(f"/api/doctor/patients/{self.ram.pk}/").status_code, 404)

    def test_doctor_verifies_extracted_vital(self):
        vital = VitalReading.objects.create(
            patient=self.ram.patient_profile, type="hba1c", value=8.2, unit="%",
            measured_at=timezone.localdate(), source=VitalSource.EXTRACTED,
        )
        self.client.force_authenticate(self.other_doctor)
        self.assertEqual(self.client.post(f"/api/doctor/vitals/{vital.pk}/verify/").status_code, 404)

        self.client.force_authenticate(self.doctor)
        self.assertEqual(self.client.get("/api/doctor/patients/").data[0]["unverified_count"], 1)
        res = self.client.post(f"/api/doctor/vitals/{vital.pk}/verify/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["verified"])
        vital.refresh_from_db()
        self.assertEqual(vital.verified_by, self.doctor)
        self.assertEqual(self.client.get("/api/doctor/patients/").data[0]["unverified_count"], 0)

    # --- Delete -------------------------------------------------------------------

    def test_patient_deletes_own_document(self):
        import os

        self.client.force_authenticate(self.ram)
        doc_id = self.upload(name="old.pdf").data["id"]
        doc = MedicalDocument.objects.get(pk=doc_id)
        path = doc.file.path
        vital = VitalReading.objects.create(
            patient=self.ram.patient_profile, type="hba1c", value=8.2, unit="%",
            measured_at=timezone.localdate(), source=VitalSource.EXTRACTED, document=doc,
        )
        url = f"/api/patient/documents/{doc_id}/"

        # Nobody else can delete it, not even the assigned doctor.
        for user in (self.sita, self.doctor):
            self.client.force_authenticate(user)
            self.assertIn(self.client.delete(url).status_code, (403, 404))
        self.assertTrue(MedicalDocument.objects.filter(pk=doc_id).exists())

        self.client.force_authenticate(self.ram)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(MedicalDocument.objects.filter(pk=doc_id).exists())
        self.assertFalse(os.path.exists(path))  # stored file removed too
        vital.refresh_from_db()
        self.assertIsNone(vital.document_id)  # the reading is kept
        self.assertTrue(AuditLog.objects.filter(action="delete_document", target_id=doc.pk).exists())
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.assertEqual(self.client.delete("/api/patient/documents/not-an-id/").status_code, 404)

    # --- File download ------------------------------------------------------------

    def test_file_download_is_access_checked(self):
        self.client.force_authenticate(self.ram)
        doc_id = self.upload(name="lab.pdf").data["id"]
        url = f"/api/documents/{doc_id}/file/"

        res = self.client.get(url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "application/pdf")
        self.assertEqual(b"".join(res.streaming_content), PDF)
        res.close()

        self.client.force_authenticate(self.doctor)
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200)
        res.close()

        for user in (self.sita, self.other_doctor):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(url).status_code, 401)
