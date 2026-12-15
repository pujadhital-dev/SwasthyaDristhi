import { apiFetch } from './api'

// Documents and vitals API (Django: apps/records/views.py)

// ---- Patient: own records ----
export const listMyDocuments = () => apiFetch('/patient/documents/')

/** file: a File from an <input type="file">; docCategory and documentDate as in the form. */
export function uploadDocument({ file, docCategory, documentDate }) {
  const body = new FormData()
  body.append('file', file)
  body.append('doc_category', docCategory)
  body.append('document_date', documentDate)
  return apiFetch('/patient/documents/', { method: 'POST', body })
}

/** Delete one of the patient's own documents (record and stored file). */
export const deleteDocument = (id) => apiFetch(`/patient/documents/${id}/`, { method: 'DELETE' })
export const listMyVitals = (type) => apiFetch('/patient/vitals/', { params: { type } })
export const addVital = (body) => apiFetch('/patient/vitals/', { method: 'POST', body })
export const getMyDoctor = () => apiFetch('/patient/doctor/')

// ---- Doctor: assigned patients ----
export const listMyPatients = () => apiFetch('/doctor/patients/')
export const getPatient = (id) => apiFetch(`/doctor/patients/${id}/`)
export const listPatientDocuments = (id) => apiFetch(`/doctor/patients/${id}/documents/`)
export const listPatientVitals = (id, type) => apiFetch(`/doctor/patients/${id}/vitals/`, { params: { type } })
export const listDoctorDocuments = (params) => apiFetch('/doctor/documents/', { params })
export const verifyVital = (id) => apiFetch(`/doctor/vitals/${id}/verify/`, { method: 'POST' })

// ---- Both roles ----
/** One document with its extracted text (ocr_text) and patient name. */
export const getDocument = (id) => apiFetch(`/documents/${id}/`)
/** Read a processed or failed document again; returns it with status "uploaded". */
export const reprocessDocument = (id) => apiFetch(`/documents/${id}/reprocess/`, { method: 'POST' })

/**
 * Opens a stored document in a new tab. The file needs the JWT, so it is fetched
 * as a Blob and shown from a temporary object URL instead of a plain link.
 */
export async function openDocumentFile(doc) {
  // Open the tab first, inside the click, so pop-up blockers allow it.
  const tab = window.open('', '_blank')
  try {
    const res = await apiFetch(`/documents/${doc.id}/file/`, { raw: true })
    const url = URL.createObjectURL(await res.blob())
    if (tab) tab.location.href = url
    else window.location.assign(url)
    // Give the tab time to load the file before the URL is released.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) {
    tab?.close()
    throw err
  }
}
