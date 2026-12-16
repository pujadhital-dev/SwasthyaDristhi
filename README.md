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
   - [Document library](#document-library-doctor-documents-patient-my-records)
   - [Deleting documents](#deleting-documents)
   - [OCR](#ocr-reading-text-from-documents)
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
sudo apt install tesseract-ocr   # optional: only for OCR_ENGINE=tesseract; poppler is not needed
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt   # includes PaddleOCR; its models (~30 MB) download on the first OCR
cp .env.example .env          # then fill in SECRET_KEY and, if you want real emails, the Gmail settings
python manage.py migrate      # run again after every pull that adds migrations
python manage.py createsuperuser   # this account is the Super Admin
python manage.py runserver
python manage.py process_documents   # only if the server stopped while documents were being read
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
| Documents: upload, list, secure file download, delete (patient) | Done |
| Vitals: manual entry, trends, doctor verification | Done |
| Timeline (built from documents and vitals) | Done (prescriptions join it later) |
| OCR: read text from uploaded documents (English, printed and handwritten, PaddleOCR) | Done |
| NLP: extract diagnoses, medicines, lab tests | Next |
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
| DELETE | `patient/documents/<id>/` | Delete one of your own documents (record + stored file). Doctors cannot delete |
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
| GET | `documents/<id>/` | the patient or their assigned doctor | One document with `ocr_text` and the patient's name |
| POST | `documents/<id>/reprocess/` | the patient or their assigned doctor | Read a processed or failed document again. **409** while it is still waiting or being read |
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

### Deleting documents

Only the **patient** can delete, and only their own uploads. A doctor cannot remove a patient's medical records, and neither can the Super Admin, who never handles records.

**Backend**
- **`views.py` → `PatientDocumentDetailView.delete`**: `DELETE /api/patient/documents/<id>/`. Looks the document up among the patient's own documents only, so someone else's id gives 404. Deletes the database record, writes a `delete_document` audit log entry, then removes the stored file with `transaction.on_commit`, so the file only goes once the record is gone for sure. Returns 204.
- **Readings read from the document are kept.** `VitalReading.document` is `SET_NULL`, so the value stays in the patient's vitals and only loses its link.
- **Deleting while OCR is running** is safe. The background job finds no document to update and stops quietly.
- **`apps/accounts/models.py`**: new `AuditAction.DELETE_DOCUMENT` (migration `accounts/0004_audit_delete_document`).
- **Test** `test_patient_deletes_own_document`: another patient and the assigned doctor cannot delete; the owner can. The file is removed from disk, the reading is kept with its link cleared, the audit log is written, and a second delete gives 404.

**Frontend**
- **`services/recordsService.js`**: `deleteDocument(id)`.
- **`components/common/Icon.jsx`**: new `trash` icon.
- **`DocumentLibrary.jsx`**: new prop `onDeleted(doc)`. When it is given (patient view only):
  - each table row gets a trash button;
  - the details panel gets a red **Delete** button;
  - both open a confirmation dialog that explains what is removed.
  - On success it closes the panel, shows a toast and calls `onDeleted`. On phones, delete from the details panel.
- **`pages/patient/Records.jsx`**: passes `onDeleted`, which removes the document from the list without reloading.

### OCR: reading text from documents

**How it flows.** Upload → the document is saved as `uploaded` → after the database write commits, a background thread picks it up → `processing` → `done` (text stored in `ocr_text`) or `failed` (reason in `error_message`). The browser polls every 4 seconds while any document is still in progress.

**How each file type is read:**

| File | Method |
|---|---|
| `.txt` | Read as UTF-8 |
| PDF with a text layer (made on a computer) | The page's own text, via `pdfplumber`: exact, no OCR |
| Scanned PDF (no text layer) | Each page rendered at 300 dpi, then OCR. First 20 pages only (`OCR_MAX_PAGES`) |
| JPG / PNG photo | EXIF rotation fixed, then OCR |
| Chest X-ray category | Skipped: no text to read. The computer-vision step will handle these |

**OCR engine: PaddleOCR (default).** Tesseract could not read handwriting, so OCR now uses PaddleOCR (`OCR_ENGINE=paddle`). It finds each line of text with a detection model and reads it with a recognition model (PP-OCRv6 *small* pair). It gets the photo as it is: binarising, the Tesseract clean-up, makes it worse.
- **Models:** `PP-OCRv6_small_det` + `PP-OCRv6_small_rec`, downloaded to `~/.paddlex/official_models` on the first OCR. Loaded once per server process and shared by the worker threads, which take turns (the model is not thread-safe).
- **Speed (8-core CPU, no GPU):** about 4 s for a clean report image and 7–16 s for a phone photo. The first read after a server start adds ~10 s to load the models. The `medium` pair read the handwritten page slightly better but took 55–85 s, so it is not the default.
- **Detection tuned for handwriting:** the image is shrunk to at most 1600 px on its long side for detection only (recognition reads full-size crops), and the box threshold is 0.5 instead of 0.6. With the defaults a whole handwritten line was missed.
- **oneDNN is off** (`enable_mkldnn=False`): paddlepaddle 3.3 crashes with `ConvertPirAttribute2RuntimeAttribute not support` when it is on.
- **Reading order:** PaddleOCR returns boxes, not lines. Boxes whose middles are within half a line height form one row, read left to right ("Name:" and "Jane Doe" in two columns end up on one line). A gap taller than a typical line starts a new paragraph.
- **Clean-up and confidence:** each line has a score from 0 to 1. Lines under 0.5 (logo text, specks) and lines with no letters or digits are dropped. The page confidence is the line scores averaged, longer lines counting more, as 0-100.

| Upload (real test files) | Tesseract | PaddleOCR |
|---|---|---|
| Generated check-up report (clean digital image) | 92, practically exact | 99, exact |
| Photo of a printed pathology report | 86, a few junk words from the logo and margin | 99, exact; the sideways "Pathology Report" margin text appears as one line |
| Photo of a handwritten notebook page | 45, mostly wrong | 95, nearly every line right; some letters misread ("Airst" for "First", "loot" for "100+"), arrows lost |

PaddleOCR is confident even where it misreads handwriting, so handwritten pages are seldom flagged as low confidence. The text is still a machine reading: check it against the original before relying on it.

**Tesseract (fallback, `OCR_ENGINE=tesseract`).** Lighter, no model downloads, good on clean print. Tesseract runs with `eng` (reports and doctors use English) and the LSTM engine. Each image is read with **two page-layout modes**: 3 (automatic) and 6 (one block, row by row). The result Tesseract is more confident about is kept. On real uploads, a photo of a pathology report scored 86 with mode 3 against 78 with mode 6; a plain table-style sample did better with 6.

**Tesseract confidence and clean-up.** Tesseract scores every word from 0 to 100.
- Words under 30 are dropped. In testing these were logos, sideways margin text and specks.
- Lines left with no letters or digits are dropped.
- Bullets misread as `e`, `¢`, `«` are turned back into `•`.
- The document's confidence (word scores averaged, longer words counting more) is stored in `ocr_confidence`. Below 60 the app shows a **low-confidence** warning.

**Handwriting is not supported by Tesseract** (see the table above); use PaddleOCR for it.

**Settings** (`config/settings.py`, overridable in `.env`):

| Setting | Default | What |
|---|---|---|
| `DOCUMENT_PROCESSING_ENABLED` | `True` | Start OCR in the background after upload (tests turn it off) |
| `DOCUMENT_PROCESSING_WORKERS` | `2` | Background threads per server process |
| `OCR_ENGINE` | `paddle` | `paddle` (PaddleOCR) or `tesseract` |
| `OCR_PADDLE_DET_MODEL` | `PP-OCRv6_small_det` | PaddleOCR text detection model (`PP-OCRv6_tiny_det`, `_small_det`, `_medium_det`) |
| `OCR_PADDLE_REC_MODEL` | `PP-OCRv6_small_rec` | PaddleOCR recognition model (`PP-OCRv6_tiny_rec`, `_small_rec`, `_medium_rec`) |
| `OCR_CPU_THREADS` | CPU cores, at most 8 | Threads PaddleOCR uses for one page |
| `OCR_LANGUAGES` | `eng` | Tesseract only: language packs, joined with `+` if more are ever needed. A missing pack is skipped with a warning in the log |
| `TESSERACT_CMD` | empty | Tesseract only: full path to `tesseract`, only if it is not on PATH |
| `OCR_MAX_PAGES` | `20` | Scanned PDF pages read per document |
| `OCR_PSM_MODES` | `3,6` | Tesseract only: page layout modes tried on each image; the most confident one wins. 3 = automatic, 6 = rows of a table |

**Limitation of threads:** if the server stops mid-read, those documents stay `uploaded`/`processing`. Run `python manage.py process_documents` to finish them.

**Backend: `backend/apps/records/ocr.py`** (no database access, only text extraction)
- **`extract_text(path, file_type)`**: entry point. Picks the reader for the file type and returns `OcrResult(text, method, pages, confidence)`. `confidence` is `None` when the text was exact (`.txt`, PDF text layer). For mixed PDFs it is a character-weighted average, with text-layer pages counting as 100. `method` is `text`, `pdf_text`, `ocr` or `pdf_text+ocr`. Raises `OcrError` with a message that is safe to show users.
- **`_read_text_file(path)`**: decodes UTF-8 (bad bytes are replaced, not fatal).
- **`_read_image(path)`**: opens the image with Pillow, applies the EXIF rotation that phones store, then calls `ocr_image`.
- **`_open_pdf(path)`**: opens a PDF; a damaged or password-protected file becomes a clear `OcrError`.
- **`_read_pdf(path)`**: per page: uses the text layer if it has at least 30 characters, otherwise renders the page and OCRs it.
- **`ocr_image(image)`**: OCRs one PIL image with the engine in `OCR_ENGINE` (`paddle_ocr_image`, or `tesseract_ocr_image` with `ocr_languages()`). Returns `OcrPage(text, confidence, chars)`.
- **`paddle_ocr_image(image)`**: reads the lines with `_read_lines`, drops lines under `MIN_LINE_CONFIDENCE` (0.5) and lines with no letters or digits, orders them with `lines_to_text` and scores them with `score_lines`.
- **`_paddle_engine()`**: loads the PaddleOCR pipeline once per process with the settings above (models from `OCR_PADDLE_DET_MODEL` / `OCR_PADDLE_REC_MODEL`, orientation and unwarping models off, oneDNN off). Sets `PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK` to skip PaddleX's slow host check. A missing package or a model that cannot be downloaded or loaded becomes an `OcrError`.
- **`_read_lines(image)`**: converts the image to the BGR array PaddleOCR expects, runs it under `_paddle_lock` (one page at a time per process) and returns `TextLine(x1, y1, x2, y2, text, score)` for each line found.
- **`lines_to_text(lines)`**: puts the boxes in reading order: groups them into rows (middles within half a line height), sorts each row left to right, and adds a blank line where the gap between rows is taller than the median line height.
- **`score_lines(lines)`**: line scores averaged, each line counting by its length, as 0-100.
- **`ocr_languages()`** (Tesseract): compares `OCR_LANGUAGES` with the packs Tesseract has installed. Falls back to the ones present; raises `OcrError` if Tesseract or every pack is missing.
- **`tesseract_ocr_image(image, languages)`**: runs `preprocess`, then reads the image once per mode in `OCR_PSM_MODES` and keeps the most confident result. Returns `OcrPage(text, confidence, chars)`.
- **`_read_words(image, languages, psm)`**: Tesseract's word list with positions (block, paragraph, line) and confidence. 120 s timeout per page.
- **`score_words(words)`**: confidence averaged over the words, with each word counting by its length, so stray marks barely count.
- **`words_to_text(words)`**: rebuilds lines and paragraphs, dropping words under `MIN_WORD_CONFIDENCE` (30) and lines with no letters or digits.
- **`preprocess(image)`** (Tesseract only): grayscale → upscale to at least 1800 px wide → divide by a blurred copy to remove shadows and uneven lighting → denoise → black/white with Otsu's threshold → `deskew`.
- **`deskew(bw)`**: measures the tilt of the text from the ink pixels and straightens it. Only tilts between 1° and 15° are corrected: on straight text the measurement reads up to ~0.8°. After rotating, the image is made black and white again.
- **`clean_text(text)`**: Unicode NFC normalisation, misread bullets fixed (`BULLET_RE`), single spaces, no long runs of blank lines, capped at 200,000 characters.

**Backend: `backend/apps/records/processing.py`** (the pipeline and the background threads)
- **`enqueue(doc_id)`**: schedules processing with `transaction.on_commit`, so a thread never reads a document that is not saved yet. Does nothing when `DOCUMENT_PROCESSING_ENABLED` is off.
- **`_get_executor()`**: one shared `ThreadPoolExecutor`, created on first use.
- **`_run_in_thread(doc_id)`**: runs `process_document`, logs any crash, and closes the thread's database connection.
- **`process_document(doc_id)`**: claims the document with a conditional update (`uploaded` → `processing`), so two workers never read the same file. Runs `extract_text` and stores the text or the failure. Empty text counts as failed ("Upload a clearer photo or scan"). Unexpected errors are logged and shown to users as a generic message. Returns `False` if the document was not waiting.
- **`reset_for_processing(doc_id)`**: puts a `done` or `failed` document back to `uploaded`. Refuses one that is already waiting or being read.

**Backend: other changes**
- **`views.py`**:
  - `document_or_404(user, pk)`: one access check (the patient or their assigned doctor; same 404 for missing and forbidden). Now also used by the file download.
  - `DocumentDetailView`: `GET /api/documents/<id>/`.
  - `DocumentReprocessView`: `POST /api/documents/<id>/reprocess/`.
  - The upload view calls `enqueue` after saving.
- **`models.py`**: new `MedicalDocument.ocr_confidence` (float, 0-100, empty when the text was exact). Migration `records/0002_document_ocr_confidence`.
- **`serializers.py`**: every document now includes `ocr_confidence` (rounded). `DocumentSerializer` takes `with_text` in its context to add `ocr_text`. Only the detail view sets it, so lists stay small.
- **`management/commands/process_documents.py`**: `python manage.py process_documents` reads waiting and interrupted documents in the foreground. `--failed` also retries failed ones, `--all` re-reads everything, `--id` does one document.
- **`test_ocr.py`** (26 tests): PaddleOCR is the default engine and `OCR_ENGINE=tesseract` switches, Paddle reading order (rows, columns, paragraphs), unsure and empty Paddle lines dropped, missing PaddleOCR fails with a message, confidence stored, low-confidence Tesseract words dropped, best layout mode chosen, bullets fixed, each file type, the PDF text layer vs scanned pages, chest X-ray skip, broken PDF, missing Tesseract, blank result, hidden internal errors, single processing, English as the default language, language fallback, image clean-up, queueing after commit, detail and reprocess API with access checks, the management command. Two tests run the real engines: PaddleOCR (skipped unless its models are already downloaded, so tests never download) and Tesseract (skipped when not installed). Mocks are used elsewhere.
- **`requirements.txt`**: `paddleocr`, `paddlepaddle`, `pytesseract`, `pdfplumber`, `opencv-contrib-python`, `numpy`, `pillow`.

**Frontend**
- **`hooks/useApi.js`**: new `refresh()`: refetches without a loading state, and keeps the old data if the request fails (for polling).
- **`hooks/useProcessingPoll.js`**: `useProcessingPoll(docs, refresh)` calls `refresh` every 4 s while any document is `uploaded` or `processing`, and stops once none are. `isInProgress(doc)` is exported too. Used on patient Overview and My records, doctor Documents and Patient detail.
- **`services/recordsService.js`**: `getDocument(id)`, `reprocessDocument(id)`.
- **`components/medical/DocumentLibrary.jsx`**:
  - The drawer keeps the selected document's id, so it updates live as polling brings new status.
  - `ExtractedText({ doc })` loads the text from the detail endpoint and shows it in a scrollable box with a **Copy** button.
  - `ReprocessButton({ doc, onChanged })` shows **Retry** for failed documents and **Read again** for processed ones.
  - New prop `onChanged` lets the page refresh after a re-read.
  - **Confidence:** the "Extracted" column shows "Text read · 92% confidence", or an amber **Low-confidence read** when it is under 60 (`LOW_CONFIDENCE`). The Extracted text section shows an amber warning in that case, and the note under the text says whether it was OCR'd (with its confidence) or copied exactly.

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
| 2026-12-16 | OCR engine switched to PaddleOCR (PP-OCRv6 small models) so handwritten notes can be read: handwritten test page went from 45 (mostly wrong) to nearly every line right. Tesseract kept as `OCR_ENGINE=tesseract`. Requirements now pin `paddleocr`, `paddlepaddle`, `opencv-contrib-python` 4.10 and `numpy` 2.3.5 (what PaddleOCR installs). Tesseract deskew now ignores tilts under 1° and re-binarises after rotating |
| 2026-12-16 | OCR accuracy: both layout modes tried and the most confident kept, junk words dropped, bullets fixed, confidence stored (`ocr_confidence`) and low-confidence warning in the UI. Fixed the records migrations: `0001` had never been recorded, so its 4 indexes were created and it was marked applied |
| 2026-12-16 | OCR is English only (`OCR_LANGUAGES=eng`); Nepali removed |
| 2026-12-15 | Patients can delete their own documents (record + file, audit logged, readings kept) |
| 2026-12-15 | OCR for uploaded documents (English + Nepali): background threads, PDF text layer or Tesseract with image clean-up, detail and reprocess API, `process_documents` command, extracted text and Retry in the UI |
| 2026-12-15 | Document library UI for doctor Documents and patient My records: status tabs, search, table view, details drawer |
| 2026-12-15 | UI theme: brand colour changed from blue to green (light green tints, `--color-brand-*` in `index.css`), Inter font, restyled dashboard shell (sidebar active bar, breadcrumb top bar, no blur), flatter cards, accent-bar stat cards, underline tabs, compact badges and tables |
| 2026-12-15 | Records: documents and vitals backend (`apps/records`), patient and doctor pages connected to it |
| 2026-12-03 | JWT login and dashboard UI for all roles |
| 2026-11-22 | User login, sign-up with email code, Super Admin API |
| earlier | Landing page UI, logo |
