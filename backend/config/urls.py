from django.urls import include, path

from apps.accounts.urls import admin_urlpatterns, auth_urlpatterns
from apps.records.urls import doctor_urlpatterns, document_urlpatterns, patient_urlpatterns

# No Django admin site: the Super Admin uses the React dashboard, backed by /api/admin/.
urlpatterns = [
    path("api/auth/", include(auth_urlpatterns)),
    path("api/admin/", include(admin_urlpatterns)),
    path("api/patient/", include(patient_urlpatterns)),
    path("api/doctor/", include(doctor_urlpatterns)),
    path("api/documents/", include(document_urlpatterns)),
]
