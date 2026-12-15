// Labels and icons for record types. Keys match the Django choices in apps/records/models.py.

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

export const PROCESSING_STATUSES = {
  uploaded: 'Queued',
  processing: 'Reading',
  done: 'Processed',
  failed: 'Failed',
}
