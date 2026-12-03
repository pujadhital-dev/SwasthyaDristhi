// Static sample data for the doctor and patient dashboards.
// Shapes follow the MongoDB schema (documents, vitals, prescriptions) so each list
// can later be replaced by an API call that returns the same fields.
// Timeline and risk flags are derived at runtime from these, as in the real system.

export const DOC_CATEGORIES = {
  lab_report: { label: 'Lab report', icon: 'flask' },
  prescription: { label: 'Prescription', icon: 'pill' },
  chest_xray: { label: 'Chest X-ray', icon: 'scan' },
  clinical_note: { label: 'Clinical note', icon: 'clipboard' },
  other: { label: 'Other', icon: 'fileText' },
}

export const VITAL_TYPES = {
  bp: { label: 'Blood pressure', unit: 'mmHg', icon: 'heart', normal: '< 130/80' },
  blood_sugar: { label: 'Fasting blood sugar', unit: 'mg/dL', icon: 'droplet', normal: '70–99' },
  hba1c: { label: 'HbA1c', unit: '%', icon: 'flask', normal: '< 5.7' },
  pulse: { label: 'Pulse', unit: 'bpm', icon: 'activity', normal: '60–100' },
  weight: { label: 'Weight', unit: 'kg', icon: 'user', normal: '' },
  spo2: { label: 'SpO₂', unit: '%', icon: 'activity', normal: '≥ 95' },
}

// ---------------- patients (patient_profiles + users) ----------------

export const patients = [
  {
    id: 'p1',
    patient_code: 'SD-2026-00014',
    full_name: 'Ram Bahadur Sharma',
    email: 'ram.sharma@example.com',
    phone: '9812345678',
    dob: '1968-04-12',
    gender: 'MALE',
    blood_group: 'B+',
    allergies: ['Penicillin'],
    chronic_conditions: ['Type 2 diabetes', 'Hypertension'],
    consent_given: true,
    assigned_at: '2026-09-02',
    last_upload: '2026-12-01',
    risk: 'high',
    flags: ['HbA1c rising for 3 reports (7.1 → 8.2%)', 'BP above 140/90 on last 2 readings'],
  },
  {
    id: 'p2',
    patient_code: 'SD-2026-00021',
    full_name: 'Sita Kumari Thapa',
    email: 'sita.thapa@example.com',
    phone: '9841122334',
    dob: '1979-11-30',
    gender: 'FEMALE',
    blood_group: 'O+',
    allergies: [],
    chronic_conditions: ['Asthma'],
    consent_given: true,
    assigned_at: '2026-10-11',
    last_upload: '2026-11-29',
    risk: 'medium',
    flags: ['Chest X-ray: possible opacity, right lower zone (78%)'],
  },
  {
    id: 'p3',
    patient_code: 'SD-2026-00033',
    full_name: 'Hari Prasad Adhikari',
    email: 'hari.adhikari@example.com',
    phone: '9803344556',
    dob: '1955-02-08',
    gender: 'MALE',
    blood_group: 'A+',
    allergies: ['Sulfa drugs', 'Aspirin'],
    chronic_conditions: ['Chronic kidney disease', 'Hypertension'],
    consent_given: true,
    assigned_at: '2026-08-19',
    last_upload: '2026-11-24',
    risk: 'medium',
    flags: ['Creatinine 1.9 mg/dL (above range)'],
  },
  {
    id: 'p4',
    patient_code: 'SD-2026-00047',
    full_name: 'Gita Rai',
    email: 'gita.rai@example.com',
    phone: '9867788990',
    dob: '1992-07-21',
    gender: 'FEMALE',
    blood_group: 'AB+',
    allergies: [],
    chronic_conditions: [],
    consent_given: true,
    assigned_at: '2026-11-20',
    last_upload: '2026-11-21',
    risk: 'low',
    flags: [],
  },
  {
    id: 'p5',
    patient_code: 'SD-2026-00052',
    full_name: 'Bikash Gurung',
    email: 'bikash.gurung@example.com',
    phone: '9819900112',
    dob: '1984-01-05',
    gender: 'MALE',
    blood_group: 'O-',
    allergies: ['Ibuprofen'],
    chronic_conditions: ['Type 2 diabetes'],
    consent_given: true,
    assigned_at: '2026-11-02',
    last_upload: '2026-11-15',
    risk: 'low',
    flags: [],
  },
]

export const assignedDoctor = {
  full_name: 'Anjali Shrestha',
  specialty: 'Internal Medicine',
  qualification: 'MBBS, MD (Internal Medicine)',
  nmc_number: '12874',
  assigned_at: '2026-09-02',
}

// ---------------- documents ----------------

export const documents = [
  {
    id: 'd1',
    patient_id: 'p1',
    file_name: 'HbA1c_Lipid_Dec2026.pdf',
    file_type: 'pdf',
    doc_category: 'lab_report',
    document_date: '2026-12-01',
    created_at: '2026-12-01T09:12:00',
    processing_status: 'done',
    entities: {
      diagnoses: ['Type 2 diabetes mellitus'],
      medicines: [],
      lab_tests: [
        { name: 'HbA1c', value: '8.2', unit: '%', flag: 'high' },
        { name: 'LDL cholesterol', value: '142', unit: 'mg/dL', flag: 'high' },
        { name: 'Fasting glucose', value: '168', unit: 'mg/dL', flag: 'high' },
      ],
    },
  },
  {
    id: 'd2',
    patient_id: 'p1',
    file_name: 'BP_log_photo.jpg',
    file_type: 'image',
    doc_category: 'other',
    document_date: '2026-11-28',
    created_at: '2026-11-28T18:40:00',
    processing_status: 'processing',
  },
  {
    id: 'd3',
    patient_id: 'p2',
    file_name: 'Chest_PA_view.png',
    file_type: 'image',
    doc_category: 'chest_xray',
    document_date: '2026-11-29',
    created_at: '2026-11-29T11:05:00',
    processing_status: 'done',
    xray_finding: { label: 'Possible opacity – right lower zone', confidence: 0.78 },
  },
  {
    id: 'd4',
    patient_id: 'p3',
    file_name: 'KFT_Report.pdf',
    file_type: 'pdf',
    doc_category: 'lab_report',
    document_date: '2026-11-24',
    created_at: '2026-11-24T08:30:00',
    processing_status: 'done',
    entities: {
      diagnoses: ['Chronic kidney disease stage 3'],
      medicines: [],
      lab_tests: [
        { name: 'Creatinine', value: '1.9', unit: 'mg/dL', flag: 'high' },
        { name: 'eGFR', value: '38', unit: 'mL/min', flag: 'low' },
        { name: 'Potassium', value: '4.8', unit: 'mmol/L', flag: 'normal' },
      ],
    },
  },
  {
    id: 'd5',
    patient_id: 'p1',
    file_name: 'Old_prescription_scan.jpg',
    file_type: 'image',
    doc_category: 'prescription',
    document_date: '2026-09-05',
    created_at: '2026-11-20T14:02:00',
    processing_status: 'failed',
    error_message: 'The image is too blurry to read. Please upload a clearer photo.',
  },
  {
    id: 'd6',
    patient_id: 'p1',
    file_name: 'HbA1c_Sep2026.pdf',
    file_type: 'pdf',
    doc_category: 'lab_report',
    document_date: '2026-09-03',
    created_at: '2026-09-04T10:00:00',
    processing_status: 'done',
    entities: {
      diagnoses: ['Type 2 diabetes mellitus'],
      medicines: [],
      lab_tests: [{ name: 'HbA1c', value: '7.6', unit: '%', flag: 'high' }],
    },
  },
  {
    id: 'd7',
    patient_id: 'p1',
    file_name: 'OPD_note_Sep.txt',
    file_type: 'text',
    doc_category: 'clinical_note',
    document_date: '2026-09-02',
    created_at: '2026-09-02T16:20:00',
    processing_status: 'done',
    entities: {
      diagnoses: ['Hypertension', 'Type 2 diabetes mellitus'],
      medicines: ['Metformin 500 mg', 'Amlodipine 5 mg'],
      lab_tests: [],
    },
  },
  {
    id: 'd8',
    patient_id: 'p4',
    file_name: 'CBC_Nov.pdf',
    file_type: 'pdf',
    doc_category: 'lab_report',
    document_date: '2026-11-21',
    created_at: '2026-11-21T07:50:00',
    processing_status: 'uploaded',
  },
]

// ---------------- vitals ----------------
// value = main value (systolic for BP), value_2 = diastolic (BP only).

const bpSeries = [
  ['2026-06-10', 132, 84],
  ['2026-07-08', 136, 86],
  ['2026-08-05', 134, 85],
  ['2026-09-02', 138, 88],
  ['2026-10-01', 141, 90],
  ['2026-10-29', 139, 89],
  ['2026-11-15', 144, 92],
  ['2026-11-28', 146, 93],
]

export const vitals = [
  ...bpSeries.map(([d, s, di], i) => ({
    id: `v-bp-${i}`,
    patient_id: 'p1',
    type: 'bp',
    value: s,
    value_2: di,
    unit: 'mmHg',
    measured_at: d,
    source: i === bpSeries.length - 1 ? 'extracted' : 'manual',
    verified: i !== bpSeries.length - 1,
  })),
  ...[
    ['2026-03-02', 7.1],
    ['2026-06-04', 7.4],
    ['2026-09-03', 7.6],
    ['2026-12-01', 8.2],
  ].map(([d, v], i) => ({
    id: `v-a1c-${i}`,
    patient_id: 'p1',
    type: 'hba1c',
    value: v,
    unit: '%',
    measured_at: d,
    source: 'extracted',
    verified: i < 3,
  })),
  ...[
    ['2026-07-01', 142],
    ['2026-08-01', 150],
    ['2026-09-03', 148],
    ['2026-10-02', 155],
    ['2026-11-01', 161],
    ['2026-12-01', 168],
  ].map(([d, v], i) => ({
    id: `v-bs-${i}`,
    patient_id: 'p1',
    type: 'blood_sugar',
    value: v,
    unit: 'mg/dL',
    measured_at: d,
    source: 'extracted',
    verified: i < 5,
  })),
  ...[
    ['2026-06-10', 78.5],
    ['2026-08-05', 79.2],
    ['2026-10-01', 80.1],
    ['2026-11-28', 80.6],
  ].map(([d, v], i) => ({
    id: `v-wt-${i}`,
    patient_id: 'p1',
    type: 'weight',
    value: v,
    unit: 'kg',
    measured_at: d,
    source: 'manual',
    verified: true,
  })),
  { id: 'v-pulse', patient_id: 'p1', type: 'pulse', value: 82, unit: 'bpm', measured_at: '2026-11-28', source: 'manual', verified: true },
  { id: 'v-spo2', patient_id: 'p1', type: 'spo2', value: 97, unit: '%', measured_at: '2026-11-28', source: 'manual', verified: true },
]

// ---------------- prescriptions ----------------

export const prescriptions = [
  {
    id: 'rx1',
    patient_id: 'p1',
    status: 'draft',
    created_at: '2026-12-01T10:02:00',
    ai_draft: {
      medicines: [
        { name: 'Metformin', dose: '1000 mg', frequency: 'Twice daily after meals', duration: '3 months' },
        { name: 'Glimepiride', dose: '1 mg', frequency: 'Once daily before breakfast', duration: '3 months' },
        { name: 'Amlodipine', dose: '10 mg', frequency: 'Once daily', duration: '3 months' },
        { name: 'Atorvastatin', dose: '20 mg', frequency: 'Once daily at night', duration: '3 months' },
      ],
      care_plan:
        'HbA1c has risen across the last three reports and BP is above target. Increase metformin, add a sulfonylurea, raise amlodipine and start a statin for LDL 142. Repeat HbA1c and lipid profile in 3 months; home BP log twice a week.',
      sources: ['HbA1c_Lipid_Dec2026.pdf', 'HbA1c_Sep2026.pdf', 'OPD_note_Sep.txt'],
    },
    final: null,
  },
  {
    id: 'rx2',
    patient_id: 'p3',
    status: 'draft',
    created_at: '2026-11-24T12:15:00',
    ai_draft: {
      medicines: [
        { name: 'Losartan', dose: '50 mg', frequency: 'Once daily', duration: '1 month' },
        { name: 'Calcium carbonate', dose: '500 mg', frequency: 'Twice daily with meals', duration: '1 month' },
      ],
      care_plan:
        'eGFR 38 with creatinine 1.9. Switch to an ARB for renal protection, avoid NSAIDs, low-salt diet. Repeat KFT and potassium in 2 weeks.',
      sources: ['KFT_Report.pdf'],
    },
    final: null,
  },
  {
    id: 'rx3',
    patient_id: 'p1',
    status: 'approved',
    created_at: '2026-09-03T11:00:00',
    approved_at: '2026-09-03T15:40:00',
    doctor_name: 'Anjali Shrestha',
    ai_draft: {
      medicines: [
        { name: 'Metformin', dose: '500 mg', frequency: 'Twice daily after meals', duration: '3 months' },
        { name: 'Amlodipine', dose: '5 mg', frequency: 'Once daily', duration: '3 months' },
      ],
      care_plan: 'Continue current treatment. Diet and walking 30 minutes a day.',
    },
    final: {
      medicines: [
        { name: 'Metformin', dose: '500 mg', frequency: 'Twice daily after meals', duration: '3 months' },
        { name: 'Amlodipine', dose: '5 mg', frequency: 'Once daily in the morning', duration: '3 months' },
      ],
      care_plan: 'Continue current treatment. Reduce salt and sugar; walk 30 minutes a day. Recheck HbA1c in 3 months.',
      doctor_notes: 'Patient counselled on diet. Review with new reports.',
    },
  },
  {
    id: 'rx4',
    patient_id: 'p2',
    status: 'rejected',
    created_at: '2026-11-29T12:00:00',
    ai_draft: {
      medicines: [{ name: 'Amoxicillin', dose: '500 mg', frequency: 'Three times daily', duration: '7 days' }],
      care_plan: 'Possible right lower zone pneumonia on X-ray. Empirical antibiotic and repeat X-ray in 2 weeks.',
    },
    final: { doctor_notes: 'Rejected: X-ray finding needs clinical correlation; patient called for examination first.' },
  },
]

// ---------------- helpers ----------------

export const getPatient = (id) => patients.find((p) => p.id === id)
export const documentsFor = (patientId) =>
  documents.filter((d) => d.patient_id === patientId).sort((a, b) => b.document_date.localeCompare(a.document_date))
export const vitalsFor = (patientId, type) =>
  vitals
    .filter((v) => v.patient_id === patientId && (!type || v.type === type))
    .sort((a, b) => a.measured_at.localeCompare(b.measured_at))
export const prescriptionsFor = (patientId) =>
  prescriptions.filter((r) => r.patient_id === patientId).sort((a, b) => b.created_at.localeCompare(a.created_at))

/** Latest reading of each vital type for a patient. */
export function latestVitals(patientId) {
  const out = {}
  for (const v of vitalsFor(patientId)) out[v.type] = v
  return out
}

/** Builds the timeline (newest first) from documents, vitals and prescriptions, as the backend will. */
export function timelineFor(patientId) {
  const events = []
  for (const d of documentsFor(patientId)) {
    events.push({
      id: `t-${d.id}`,
      date: d.document_date,
      kind: 'document',
      icon: DOC_CATEGORIES[d.doc_category].icon,
      title: `${DOC_CATEGORIES[d.doc_category].label} uploaded`,
      detail: d.file_name,
      doc: d,
    })
  }
  for (const r of prescriptionsFor(patientId).filter((x) => x.status === 'approved')) {
    events.push({
      id: `t-${r.id}`,
      date: r.approved_at.slice(0, 10),
      kind: 'prescription',
      icon: 'pill',
      title: 'Prescription approved',
      detail: r.final.medicines.map((m) => `${m.name} ${m.dose}`).join(', '),
    })
  }
  const bp = vitalsFor(patientId, 'bp')
  for (const v of bp.slice(-3)) {
    events.push({
      id: `t-${v.id}`,
      date: v.measured_at,
      kind: 'vital',
      icon: 'heart',
      title: 'Blood pressure recorded',
      detail: `${v.value}/${v.value_2} mmHg${v.source === 'extracted' ? ' · read from a report' : ''}`,
      warn: v.value >= 140 || v.value_2 >= 90,
    })
  }
  return events.sort((a, b) => b.date.localeCompare(a.date))
}

// The sample patient shown in the patient dashboard (name and ID come from the logged-in user).
export const ME = 'p1'
