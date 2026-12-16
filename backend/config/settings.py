"""Django settings for the SwasthyaDrishti backend."""

import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_list(name, default=""):
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


# --- Core -------------------------------------------------------------------

SECRET_KEY = os.getenv("SECRET_KEY", "django-insecure-dev-only-change-me")
DEBUG = os.getenv("DEBUG", "False").lower() in ("1", "true", "yes")
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1")


# --- Applications -----------------------------------------------------------

INSTALLED_APPS = [
    # Django's built-ins, re-declared with ObjectId primary keys (see config/apps.py).
    "config.apps.MongoAuthConfig",
    "config.apps.MongoContentTypesConfig",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third party
    "rest_framework",
    "corsheaders",
    # Local
    "apps.accounts",
    "apps.records",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"


# --- Database (MongoDB) -----------------------------------------------------

DATABASES = {
    "default": {
        "ENGINE": "django_mongodb_backend",
        "HOST": os.getenv("MONGODB_URI", "mongodb://localhost:27017"),
        "NAME": os.getenv("MONGODB_NAME", "swasthyadrishti"),
    },
}

DEFAULT_AUTO_FIELD = "django_mongodb_backend.fields.ObjectIdAutoField"

# Django's own migrations assume integer ids, so MongoDB versions are generated here.
MIGRATION_MODULES = {
    "auth": "mongo_migrations.auth",
    "contenttypes": "mongo_migrations.contenttypes",
}


# --- Authentication ---------------------------------------------------------

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "auth": "10/minute",  # login and register attempts per IP
        "otp": "10/minute",  # code checks, resends and password resets per IP
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "AUTH_HEADER_TYPES": ("Bearer",),
    "UPDATE_LAST_LOGIN": False,  # LoginView already updates last_login
}


# --- Email (verification codes, password reset) ------------------------------
# With no EMAIL_HOST_USER set, emails are printed in the runserver terminal instead.

EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
EMAIL_BACKEND = (
    "django.core.mail.backends.smtp.EmailBackend"
    if EMAIL_HOST_USER
    else "django.core.mail.backends.console.EmailBackend"
)
EMAIL_HOST = os.getenv("EMAIL_HOST", "smtp.gmail.com")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587"))
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS", "True").lower() in ("1", "true", "yes")
EMAIL_TIMEOUT = 15
# `or` (not a getenv default) so an empty `DEFAULT_FROM_EMAIL=` line in .env also falls back.
DEFAULT_FROM_EMAIL = (
    os.getenv("DEFAULT_FROM_EMAIL")
    or f"SwasthyaDrishti <{EMAIL_HOST_USER or 'no-reply@swasthyadrishti.local'}>"
)


# --- CORS (React dev server) ------------------------------------------------

CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)


# --- Internationalization ---------------------------------------------------

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kathmandu"
USE_I18N = True
USE_TZ = True


# --- Static & media ---------------------------------------------------------

STATIC_URL = "static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
# Medical files are not served from MEDIA_URL: they are sent by /api/documents/<id>/file/
# after an access check (apps/records/views.py). Never add a public static() route for them.


# --- Document processing (OCR) ------------------------------------------------
# See apps/records/ocr.py and apps/records/processing.py.

# Run OCR in background threads right after an upload. Tests turn this off and call the pipeline directly.
DOCUMENT_PROCESSING_ENABLED = os.getenv("DOCUMENT_PROCESSING_ENABLED", "True").lower() in ("1", "true", "yes")
DOCUMENT_PROCESSING_WORKERS = int(os.getenv("DOCUMENT_PROCESSING_WORKERS", "2"))
# OCR engine: "paddle" (PaddleOCR: reads print and handwriting) or "tesseract" (lighter; print only).
OCR_ENGINE = os.getenv("OCR_ENGINE", "paddle").lower()
# PaddleOCR models, downloaded to ~/.paddlex/official_models on first use. The "small" pair reads a
# handwritten page in about 7 s on an 8-core CPU; the "medium" pair is slightly more accurate but ~8x slower.
OCR_PADDLE_DET_MODEL = os.getenv("OCR_PADDLE_DET_MODEL", "PP-OCRv6_small_det")
OCR_PADDLE_REC_MODEL = os.getenv("OCR_PADDLE_REC_MODEL", "PP-OCRv6_small_rec")
OCR_CPU_THREADS = int(os.getenv("OCR_CPU_THREADS") or min(8, os.cpu_count() or 1))
# Tesseract only: language packs, joined with "+" (e.g. "eng+hin" to add another). Reports are in English.
OCR_LANGUAGES = os.getenv("OCR_LANGUAGES", "eng")
# Tesseract only: full path to the tesseract program, only needed when it is not on PATH.
TESSERACT_CMD = os.getenv("TESSERACT_CMD", "")
# Scanned PDFs: pages beyond this are not OCR'd (keeps one upload from blocking a worker for minutes).
OCR_MAX_PAGES = int(os.getenv("OCR_MAX_PAGES", "20"))
# Tesseract only: page layout modes to try on each image; the one with the highest confidence wins.
# 3 = automatic (real reports: headers, columns, side text), 6 = one block read row by row (plain tables).
OCR_PSM_MODES = [int(m) for m in os.getenv("OCR_PSM_MODES", "3,6").split(",") if m.strip()]
