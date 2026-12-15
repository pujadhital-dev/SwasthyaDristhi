from django.urls import path

from . import views

patient_urlpatterns = [
    path("documents/", views.PatientDocumentListCreateView.as_view(), name="patient-documents"),
    path("documents/<str:pk>/", views.PatientDocumentDetailView.as_view(), name="patient-document"),
    path("vitals/", views.PatientVitalListCreateView.as_view(), name="patient-vitals"),
    path("doctor/", views.PatientDoctorView.as_view(), name="patient-doctor"),
]

doctor_urlpatterns = [
    path("patients/", views.DoctorPatientListView.as_view(), name="doctor-patients"),
    path("patients/<str:pk>/", views.DoctorPatientDetailView.as_view(), name="doctor-patient"),
    path("patients/<str:pk>/documents/", views.DoctorPatientDocumentsView.as_view(), name="doctor-patient-documents"),
    path("patients/<str:pk>/vitals/", views.DoctorPatientVitalsView.as_view(), name="doctor-patient-vitals"),
    path("documents/", views.DoctorDocumentListView.as_view(), name="doctor-documents"),
    path("vitals/<str:pk>/verify/", views.DoctorVerifyVitalView.as_view(), name="doctor-vital-verify"),
]

document_urlpatterns = [
    path("<str:pk>/", views.DocumentDetailView.as_view(), name="document-detail"),
    path("<str:pk>/reprocess/", views.DocumentReprocessView.as_view(), name="document-reprocess"),
    path("<str:pk>/file/", views.DocumentFileView.as_view(), name="document-file"),
]
