# SwasthyaDristhi using OCR,NLP and Computer Vision
SwasthyaDrishti is an AI-powered clinical assistant that helps patients manage medical records and doctors review patient histories through chronological timelines, trend analysis, and explainable risk flags. It supports case-based Q&amp;A and draft prescriptions for doctors to review and approve, keeping final medical decisions in their hands.

---

## Contents

1. [Tech stack](#tech-stack)
2. [Running the project](#running-the-project)
3. [Roles](#roles)
4. [Progress](#progress)
5. [Project structure](#project-structure)
6. [API reference](#api-reference)
7. [Implementation notes](#implementation-notes)
   - [Records: documents and vitals](#records-documents-and-vitals)
8. [Changelog](#changelog)

---

## Tech stack

| Part | Tools |
|---|---|
| Backend | Django 5.2, Django REST Framework, SimpleJWT, `django-mongodb-backend` |
| Database | MongoDB (every model uses ObjectId primary keys) |
| Frontend | React 19, React Router 7, Vite, Tailwind CSS 4 |
| Auth | Email + password, JWT access/refresh tokens, 6-digit email codes (OTP) |

## Running the project

**Backend** (needs MongoDB running on `localhost:27017`):
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # then fill in SECRET_KEY and, if you want real emails, the Gmail settings
python manage.py migrate      # run again after every pull that adds migrations
python manage.py createsuperuser   # this account is the Super Admin
python manage.py runserver
```

**Frontend:**
```bash
cd frontend
npm install
cp .env.example .env          # VITE_API_URL=http://127.0.0.1:8000/api
npm run dev                   # http://localhost:5173
```

**Tests and checks:**
```bash
cd backend && venv/bin/python manage.py test apps   # all backend tests
cd frontend && npm run lint && npm run build
```

## Roles

| Role | Created by | Can do |
|---|---|---|
| Super Admin | `createsuperuser` | Manage doctors and patients, assign a patient to a doctor. Does **not** read medical records. |
| Doctor | Super Admin | Read the records of patients **actively assigned** to them, verify AI-extracted values, review prescriptions. |
| Patient | Self sign-up (email code) | Upload their own records, add vitals, see their timeline and approved prescriptions. |

## Progress

| Feature | Status |
|---|---|
| Landing page | Done |
| Sign-up with email code, login (JWT), forgot password | Done |
| Super Admin dashboard: doctors, patients, assignments | Done |
| Doctor and patient dashboards (UI) | Done |
| Documents: upload, list, secure file download | Done |
| Vitals: manual entry, trends, doctor verification | Done |
| Timeline (built from documents and vitals) | Done (prescriptions join it later) |
| OCR: read text from uploaded documents | Next |
| NLP: extract diagnoses, medicines, lab tests | To do |
| Risk flags | To do |
| Chest X-ray analysis (computer vision) | To do |
| AI prescription drafts, doctor review and approval | To do (UI uses sample data) |
| Case-based Q&A (RAG) | To do |

## Project structure

```
backend/
  config/            settings, root URLs, Mongo-ready auth/contenttypes apps
  apps/accounts/     users, profiles, care assignments, audit log, auth + admin API
  apps/records/      documents and vitals (models, access rules, API, tests)
  mongo_migrations/  ObjectId versions of Django's built-in migrations
  templates/emails/  OTP email templates
  media/             uploaded files (git-ignored, never served publicly)
frontend/src/
  pages/{landing,auth,admin,doctor,patient}/   one folder per role
  components/{ui,layout,medical,charts,admin,doctor,patient,auth,landing,common}/
  services/          API calls (api.js, authService, adminService, recordsService)
  hooks/             useApi, usePrescriptionReview, useDebounce, useCountdown
  config/            navigation per role, record types (records.js)
  utils/             formatting and record helpers
  data/mockData.js   sample prescriptions only (until that API exists)
```

## API reference

All endpoints are under `/api/`. Send `Authorization: Bearer <access token>` unless marked public.

**Auth** (`apps/accounts`)

| Method | Path | Who | What |
|---|---|---|---|
| POST | `auth/login/` | public | `{email, password}` → `{access, refresh, user}` |
| POST | `auth/register/` | public | Check the sign-up form and email a 6-digit code |
| POST | `auth/register/verify/` | public | `{email, code}` → creates the patient account |
| POST | `auth/register/resend/` | public | Send a new sign-up code |
| POST | `auth/password/forgot/` | public | Email a reset code |
| POST | `auth/password/verify/` | public | `{email, code}` → `{reset_token}` |
| POST | `auth/password/reset/` | public | `{reset_token, password}` |
| POST | `auth/refresh/` | public | `{refresh}` → new access token |
| GET | `auth/me/` | any user | The logged-in user and profile |

**Super Admin** (`apps/accounts`)

| Method | Path | What |
|---|---|---|
| GET | `admin/stats/` | Dashboard counts and doctor workload |
| GET | `admin/patients/` | Patients (search, filter, pages) |
| PATCH | `admin/patients/<id>/` | Assign/unassign a doctor, activate/deactivate |
| GET, POST | `admin/doctors/` | List or create doctors |
| GET | `admin/doctors/options/` | Doctors for the "assign" menu |
| GET, PATCH | `admin/doctors/<id>/` | One doctor |

**Patient** (`apps/records`): only the patient's own records

| Method | Path | What |
|---|---|---|
| GET | `patient/documents/` | Own documents, newest report date first |
| POST | `patient/documents/` | Upload (multipart: `file`, `doc_category`, `document_date`) |
| GET | `patient/vitals/?type=bp` | Own readings, oldest first |
| POST | `patient/vitals/` | `{type, value, value_2, measured_at}` |
| GET | `patient/doctor/` | Assigned doctor, or `null` |

**Doctor** (`apps/records`): only patients with an active care assignment

| Method | Path | What |
|---|---|---|
| GET | `doctor/patients/` | Assigned patients with document and to-verify counts |
| GET | `doctor/patients/<user id>/` | One assigned patient |
| GET | `doctor/patients/<user id>/documents/` | That patient's documents |
| GET | `doctor/patients/<user id>/vitals/?type=` | That patient's readings |
| GET | `doctor/documents/?patient=&category=&status=` | Newest 200 uploads across all patients |
| POST | `doctor/vitals/<id>/verify/` | Confirm an AI-extracted reading |

**Files**

| Method | Path | Who | What |
|---|---|---|---|
| GET | `documents/<id>/file/` | the patient or their assigned doctor | The stored file, after an access check |

Patients are addressed by their **user id** in URLs. An unassigned or unknown patient answers **404** (not 403), so ids cannot be probed.

---

## Implementation notes

What each part does, file by file and function by function. Updated with every feature.

### Records: documents and vitals

**Backend: `backend/apps/records/`**

#### `models.py`: the two collections

Choice lists (the allowed values for a field):
- `DocCategory`: `lab_report`, `prescription`, `chest_xray`, `clinical_note`, `other`.
- `FileType`: `pdf`, `image`, `text`.
- `ProcessingStatus`: `uploaded` → `processing` → `done` / `failed`. New uploads start as `uploaded`; the OCR step moves them along.
- `VitalType`: `bp`, `blood_sugar`, `hba1c`, `pulse`, `weight`, `spo2`.
- `VITAL_UNITS`: one fixed unit per type (BP is always mmHg), so readings of one type always fit on one chart.
- `VitalSource`: `manual` (typed in by the patient) or `extracted` (read from a report by AI).

Functions and models:
- **`document_upload_path(document, filename)`**: where a file is saved: `media/documents/<patient_code>/<random>.<ext>`. The random name means the stored file never shows the patient's real file name; the real name is kept in `file_name` for display.
- **`MedicalDocument`** (`documents` collection): patient, `uploaded_by`, the file (`file_url` in MongoDB), file type, category, report date and processing status. `ocr_text`, `entities`, `xray_finding` and `chunks` stay empty until the OCR / NLP / X-ray / RAG steps fill them. Added beyond `databaseschema.txt`: `file_name` and `file_size`.
- **`VitalReading`** (`vitals` collection): one measurement. For BP, `value` is systolic and `value_2` is diastolic. `verified` says whether the doctor confirmed it. Added beyond the schema: `verified_by`, `verified_at`, `created_at`.

#### `access.py`: who can see what
- **`is_object_id(value)`**: checks a string is a valid MongoDB id before it is used in a query.
- **`patient_profile_of(user)`**: the logged-in patient's profile, or 404 if the account has none.
- **`active_assignments_of(doctor_user)`**: the doctor's active `CareAssignment` rows, with the patient data loaded in the same query.
- **`assigned_patient_ids(doctor_user)`**: just the ids of the patients this doctor may read.
- **`assignment_or_404(doctor_user, patient_user_id)`**: the main access check for doctors. If the patient is not assigned to this doctor it answers 404, so a doctor cannot find out which ids exist.
- **`can_view_patient_records(user, patient)`**: true only for the patient themselves or their active doctor. The admin cannot read medical files.

#### `validators.py`: checking uploaded files
- **`MAX_UPLOAD_MB`**: the largest file accepted (20 MB).
- **`clean_file_name(name)`**: strips folder paths (`../../x.pdf` → `x.pdf`) and limits the length to 255 characters.
- **`_looks_like_text(head)`**: for `.txt` files: no null bytes and valid UTF-8 (Nepali text works).
- **`validate_document_file(upload)`**: rejects empty files, files over the limit and extensions other than PDF/JPG/PNG/TXT. It also checks the **first bytes** of the file (a real PDF starts with `%PDF-`), so a renamed HTML page or program cannot be stored as a "PDF". Returns the file type.
- **`content_type_for(document)`**: the MIME type to send a file back with, so the browser displays it properly.

#### `serializers.py`: converting between JSON and models
- **`not_in_future(value)`**: rejects dates after today (Nepal time).
- **`number(value)`**: sends `120` instead of `120.0`.
- **`DocumentSerializer`**: a document as JSON. With `with_patient`, it also adds the patient's name and code (used by the doctor's document list).
- **`DocumentUploadSerializer`**: checks an upload (file, category, date) and saves it along with the uploader.
- **`VitalSerializer`**: a reading as JSON.
- **`VitalCreateSerializer`**: checks a manual reading:
  - The value must be in a plausible range (the same ranges as the React form).
  - For BP, the diastolic value is required and must be lower than the systolic.
  - The unit is set by the server, not the browser.
  - Manual readings are saved as `verified=True`: no AI read them, so there is nothing for the doctor to check.
- **`patient_row(assignment, stats)`**: one patient as the doctor sees them: profile, age, assignment date, number of documents, last upload, number of values to verify.
- **`doctor_card(assignment)`**: the patient's assigned doctor, or `null`.

#### `views.py`: the endpoints
- **`documents_of(patient)`**: a patient's documents, newest report date first.
- **`vitals_of(patient, type)`**: a patient's readings, oldest first (the order charts need), optionally of one type.
- **`PatientDocumentListCreateView`**: list or upload the patient's own documents. Each upload writes an `AuditLog(upload_document)` entry.
- **`PatientVitalListCreateView`**: list (optional `?type=`) or add the patient's own readings.
- **`PatientDoctorView`**: the patient's assigned doctor.
- **`record_stats(patient_ids)`**: document count, last upload and unverified count for **all patients in 2 queries** instead of 3 per patient.
- **`DoctorPatientListView`**: the doctor's assigned patients.
- **`DoctorPatientDetailView`**: one assigned patient.
- **`DoctorPatientDocumentsView`** / **`DoctorPatientVitalsView`**: that patient's documents and readings.
- **`DoctorDocumentListView`**: the newest 200 uploads across all of the doctor's patients, filtered by patient, category and status.
- **`DoctorVerifyVitalView`**: marks a reading as confirmed and records who confirmed it and when.
- **`DocumentFileView`**: sends the stored file after the access check. Files are **never** served from a public `/media/` URL. It gives the same 404 for "missing" and "not yours", and tells the browser not to cache the file.

#### `urls.py`, `tests.py` and settings
- **`urls.py`**: groups the routes into `/api/patient/`, `/api/doctor/` and `/api/documents/` (included in `config/urls.py`; the app is registered in `config/settings.py`).
- **`tests.py`** (9 tests):
  - uploading and listing documents
  - rejecting bad files (`.exe`, fake PDF, empty, binary `.txt`, future date)
  - range checks on readings
  - the assigned-doctor card
  - a doctor seeing only assigned patients
  - an ended assignment removing access
  - verifying a reading
  - the access check on file downloads

**Frontend**

New files:
- **`config/records.js`**: `DOC_CATEGORIES`, `VITAL_TYPES`, `PROCESSING_STATUSES` (labels and icons; keys match the Django choices).
- **`services/recordsService.js`**: one function per endpoint above. Two need explaining:
  - **`uploadDocument()`** builds the `FormData` for the upload.
  - **`openDocumentFile(doc)`** opens a stored file. A plain link cannot carry the JWT, so it downloads the file with the token and opens it in a new tab.
- **`hooks/useApi.js`**: `useApi(load, deps)` returns `data`, `loading`, `error`, `reload` and `setData`. If an older request finishes after a newer one, its answer is ignored.
- **`utils/records.js`**:
  - `vitalsOfType`: readings of one type.
  - `latestByType`: the newest reading of each type.
  - `newestFirst`: readings sorted newest first.
  - `unverified`: readings the doctor has not confirmed.
  - `formatVitalValue`: shows BP as `140/90`.
  - `buildTimeline`: turns documents, readings and (later) prescriptions into timeline events.

Changed files:
- **`services/api.js`**: `apiFetch` can send `FormData` (uploads) and return the raw response with `raw: true` (downloads).
- **`components/medical/index.jsx`**: every document row has an **Open file** button; `SampleDataNote` takes custom text.
- **`UploadDocumentModal`**, **`AddVitalModal`**: send to the API, show a spinner while saving, display the server's error messages.
- **`VitalsCharts`**: takes `vitals` as a prop instead of reading mock data.
- **`VerifyVitalsList`**: **Confirm** calls the verify API.
- **Patient pages** (`Overview`, `Records`, `Vitals`, `Timeline`): load real data, with loading, error and empty states. The doctor card shows the doctor actually assigned.
- **Doctor pages**:
  - `Patients`: real assigned patients, with a "values to verify" filter.
  - `PatientDetail`: real documents, vitals, timeline and verification for one patient.
  - `Documents`: filters are applied on the server.
  - `Overview`: real counts, plus "Needs attention" for patients with values to verify.
- **`PatientHeader`**: shows a risk badge only once a risk level exists.

Still on sample data: the prescription screens, labelled "Preview with sample data".

### Document library (doctor Documents, patient My records)

**`frontend/src/components/medical/DocumentLibrary.jsx`**: one component behind both pages.
- **`DocumentLibrary(props)`**: status tabs with counts (All, Processed, In progress = queued + reading, Failed), a toolbar with a search box plus any extra filters the page passes in (`filters`), a table on desktop and compact cards on phones, and a "Showing x of y" footer. Search matches file name, type, and (doctor view) patient name or ID. Search and status filter run in the browser on the documents the page loaded. Clicking a row opens the details drawer. Props: `docs`, `loading`, `error`, `onRetry`, `showPatient`, `filters`, `hasServerFilters`, `emptyText`, `emptyDescription`, `emptyAction`.
- **`ResultSummary({ doc })`**: one-line summary of what was read: number of lab values and how many are out of range, the X-ray finding with confidence, "Pending" or "Could not read".
- **`DocumentDrawer({ doc, showPatient, onClose })`**: side panel with the document's details: patient, report date, upload date, file size; the error for failed files; a note while still processing; the X-ray finding with a confidence bar; a lab values table with High/Low flags; diagnoses and medicines mentioned; an **Open file** button.
- **`labTests(doc)`**, **`MetaRow`**, **`SectionTitle`**: small helpers for the drawer.

Supporting changes:
- **`components/ui/index.jsx`**: new **`Drawer({ open, onClose, title, subtitle, children, footer })`**, a right-hand panel (full width on phones) that closes on Escape or a click outside and locks page scrolling while open.
- **`components/medical/index.jsx`**: **`OpenFileButton({ doc, variant })`** is now exported and has three looks: `link` (default), `icon` (table rows; does not trigger the row click) and `button`.
- **`utils/format.js`**: new **`formatFileSize(bytes)`** gives `"240 KB"` / `"1.4 MB"`.
- **`pages/doctor/Documents.jsx`**: patient and type filters still go to the server; the status filter moved into the library's status tabs.
- **`pages/patient/Records.jsx`**: the category tabs became a type filter (with counts) in the toolbar.

---

## Changelog

| Date | Change |
|---|---|
| 2026-12-15 | Document library UI for doctor Documents and patient My records: status tabs, search, table view, details drawer |
| 2026-12-15 | UI theme: brand colour changed from blue to green (light green tints, `--color-brand-*` in `index.css`), Inter font, restyled dashboard shell (sidebar active bar, breadcrumb top bar, no blur), flatter cards, accent-bar stat cards, underline tabs, compact badges and tables |
| 2026-12-15 | Records: documents and vitals backend (`apps/records`), patient and doctor pages connected to it |
| 2026-12-03 | JWT login and dashboard UI for all roles |
| 2026-11-22 | User login, sign-up with email code, Super Admin API |
| earlier | Landing page UI, logo |
