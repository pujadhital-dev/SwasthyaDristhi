import { useRef, useState } from 'react'
import Icon from '../common/Icon'
import { Field, Modal, Spinner } from '../ui'
import { DOC_CATEGORIES } from '../../config/records'
import { uploadDocument } from '../../services/recordsService'

const MAX_MB = 10
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.txt'
const todayISO = () => new Date().toLocaleDateString('en-CA')

function fileType(file) {
  if (file.type === 'application/pdf') return 'pdf'
  if (file.type.startsWith('image/')) return 'image'
  return 'text'
}

/**
 * Patient uploads a report, scan or note (POST /api/patient/documents/).
 * onUploaded receives the saved document from the API (processing_status "uploaded").
 */
export default function UploadDocumentModal({ onClose, onUploaded }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [category, setCategory] = useState('lab_report')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function pick(f) {
    if (!f) return
    if (f.size > MAX_MB * 1024 * 1024) return setError(`The file is larger than ${MAX_MB} MB.`)
    if (!/\.(pdf|jpe?g|png|txt)$/i.test(f.name)) return setError('Upload a PDF, JPG, PNG or TXT file.')
    setError('')
    setFile(f)
    if (/x-?ray|chest/i.test(f.name)) setCategory('chest_xray')
  }

  async function submit(e) {
    e.preventDefault()
    if (saving) return
    if (!file) return setError('Choose a file to upload.')
    if (!date || date > todayISO()) return setError('Enter the date written on the report (not in the future).')
    setError('')
    setSaving(true)
    try {
      onUploaded(await uploadDocument({ file, docCategory: category, documentDate: date }))
    } catch (err) {
      // Field errors from Django (file, document_date…) are more specific than the general message.
      setError(Object.values(err.fields || {})[0] || err.message)
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title="Upload a record"
      description="Lab reports, prescriptions, chest X-rays or clinical notes."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" form="upload-form" disabled={saving} className="btn btn-primary">
            {saving ? <Spinner /> : <Icon name="upload" className="size-4" />}
            {saving ? 'Uploading…' : 'Upload'}
          </button>
        </>
      }
    >
      <form id="upload-form" onSubmit={submit} noValidate className="space-y-4">
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            <Icon name="alert" className="mt-0.5 size-4 flex-none" />
            {error}
          </p>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            pick(e.dataTransfer.files[0])
          }}
          className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
            dragging ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-slate-50'
          }`}
        >
          {file ? (
            <div className="flex items-center gap-3 text-left">
              <span className="grid size-10 flex-none place-items-center rounded-xl bg-brand-100 text-brand-600">
                <Icon name={fileType(file) === 'image' ? 'image' : 'fileText'} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-900">{file.name}</p>
                <p className="text-sm text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
              </div>
              <button type="button" onClick={() => setFile(null)} disabled={saving} aria-label="Remove file" className="btn btn-secondary px-2.5">
                <Icon name="x" className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white text-brand-600 shadow-sm">
                <Icon name="upload" className="size-6" />
              </span>
              <p className="mt-3 font-semibold text-slate-900">Drag a file here</p>
              <p className="text-sm text-slate-500">PDF, JPG, PNG or TXT · up to {MAX_MB} MB</p>
              <button type="button" onClick={() => inputRef.current?.click()} className="btn btn-secondary mt-4">
                Choose file
              </button>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => pick(e.target.files[0])}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="up-category" label="Type of record">
            <select id="up-category" value={category} onChange={(e) => setCategory(e.target.value)} className="input input-ok">
              {Object.entries(DOC_CATEGORIES).map(([id, c]) => (
                <option key={id} value={id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="up-date" label="Date on the report">
            <input id="up-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} className="input input-ok" />
          </Field>
        </div>

        <p className="flex items-start gap-2 text-sm text-slate-500">
          <Icon name="sparkles" className="mt-0.5 size-4 flex-none text-brand-500" />
          We read the text, find test results and medicines, and add them to your timeline. Your doctor checks every value.
        </p>
      </form>
    </Modal>
  )
}
