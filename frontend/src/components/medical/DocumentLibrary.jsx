// Document library used by the doctor "Documents" page and the patient "My records" page:
// status summary, toolbar (search + filters), table on desktop / cards on phones, and a details drawer.
import { useEffect, useMemo, useState } from 'react'
import Icon from '../common/Icon'
import { ConfirmDialog, Drawer, EmptyState, ErrorState, Spinner, TableSkeleton } from '../ui'
import { CategoryIcon, OpenFileButton, ProcessingBadge } from './index'
import { DOC_CATEGORIES } from '../../config/records'
import { useToast } from '../../context/ToastContext'
import { deleteDocument, getDocument, reprocessDocument } from '../../services/recordsService'
import { formatDate, formatFileSize, relativeDays } from '../../utils/format'

// Status chips: "In progress" groups queued + reading.
const STATUS_FILTERS = [
  { id: '', label: 'All' },
  { id: 'done', label: 'Processed', match: (s) => s === 'done', dot: 'bg-health-500' },
  { id: 'pending', label: 'In progress', match: (s) => s === 'uploaded' || s === 'processing', dot: 'bg-brand-400' },
  { id: 'failed', label: 'Failed', match: (s) => s === 'failed', dot: 'bg-rose-500' },
]

// Below this OCR confidence (0-100) the text is likely unreliable: usually a blurred, dark or partial photo.
const LOW_CONFIDENCE = 60

const isLowConfidence = (doc) => doc.ocr_confidence != null && doc.ocr_confidence < LOW_CONFIDENCE

function labTests(doc) {
  return doc.entities?.lab_tests || []
}

/** Short one-line summary of what was read from a document. */
function ResultSummary({ doc }) {
  const tests = labTests(doc)
  if (doc.processing_status === 'failed') return <span className="text-rose-600">Could not read</span>
  if (doc.processing_status !== 'done') return <span className="text-slate-400">Pending</span>
  if (doc.xray_finding) {
    return (
      <span className="text-slate-700">
        {doc.xray_finding.label}{' '}
        <span className="text-slate-400">{Math.round(doc.xray_finding.confidence * 100)}%</span>
      </span>
    )
  }
  if (isLowConfidence(doc)) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-amber-700">
        <Icon name="alert" className="size-3.5" />
        Low-confidence read
      </span>
    )
  }
  if (!tests.length) {
    return <span className="text-slate-500">{doc.ocr_confidence != null ? `Text read · ${doc.ocr_confidence}% confidence` : 'Text read'}</span>
  }
  const flagged = tests.filter((t) => t.flag === 'high' || t.flag === 'low').length
  return (
    <span className="text-slate-700">
      {tests.length} {tests.length === 1 ? 'value' : 'values'}
      {flagged > 0 && <span className="ml-1.5 font-medium text-amber-700">· {flagged} out of range</span>}
    </span>
  )
}

/**
 * props:
 *  docs            documents to show (already filtered by any server-side filters)
 *  loading, error, onRetry
 *  onChanged       called after a document is sent to be read again (parent refreshes its list)
 *  onDeleted(doc)  when given, documents can be deleted (patient view); called after a delete
 *                  so the parent removes it from its list
 *  showPatient     add a patient column (doctor view)
 *  filters         extra toolbar controls (e.g. patient / type selects), rendered after the search box
 *  hasServerFilters  true when the parent's filters are active, for the empty-state text
 *  emptyAction     button shown when there are no documents at all
 */
export default function DocumentLibrary({
  docs = [],
  loading,
  error,
  onRetry,
  onChanged,
  onDeleted,
  showPatient = false,
  filters,
  hasServerFilters = false,
  emptyText = 'No documents yet',
  emptyDescription,
  emptyAction,
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  // Keep the id, not the object, so the drawer shows fresh data after each poll.
  const [selectedId, setSelectedId] = useState(null)
  const selected = docs.find((d) => d.id === selectedId) || null
  const toast = useToast()
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const canDelete = Boolean(onDeleted)

  async function confirmDelete() {
    setDeleting(true)
    try {
      await deleteDocument(toDelete.id)
      if (selectedId === toDelete.id) setSelectedId(null)
      onDeleted(toDelete)
      toast('Document deleted.')
      setToDelete(null)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setDeleting(false)
    }
  }

  const counts = useMemo(
    () =>
      Object.fromEntries(
        STATUS_FILTERS.map((f) => [f.id, f.match ? docs.filter((d) => f.match(d.processing_status)).length : docs.length]),
      ),
    [docs],
  )

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const f = STATUS_FILTERS.find((x) => x.id === status)
    return docs.filter(
      (d) =>
        (!f?.match || f.match(d.processing_status)) &&
        (!q ||
          d.file_name.toLowerCase().includes(q) ||
          d.patient_name?.toLowerCase().includes(q) ||
          d.patient_code?.toLowerCase().includes(q) ||
          (DOC_CATEGORIES[d.doc_category]?.label || '').toLowerCase().includes(q)),
    )
  }, [docs, query, status])

  const filtering = Boolean(query || status || hasServerFilters)

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-soft">
      {/* Status chips */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3 pt-3">
        {STATUS_FILTERS.map((f) => {
          const active = status === f.id
          return (
            <button
              key={f.id || 'all'}
              type="button"
              onClick={() => setStatus(f.id)}
              className={`-mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 px-3 pb-2.5 text-sm font-medium whitespace-nowrap transition ${
                active
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
              }`}
            >
              {f.dot && <span className={`size-2 rounded-full ${f.dot}`} aria-hidden="true" />}
              {f.label}
              <span
                className={`rounded px-1.5 text-xs tabular-nums ${active ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'}`}
              >
                {counts[f.id]}
              </span>
            </button>
          )
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-slate-50/60 p-3 md:flex-row md:items-center">
        <label className="relative block md:w-72">
          <span className="sr-only">Search documents</span>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={showPatient ? 'Search file, patient or ID' : 'Search file name or type'}
            className="input input-ok py-2 pl-9 text-sm"
          />
        </label>
        {filters && <div className="grid flex-1 gap-2.5 sm:grid-cols-2 md:flex md:justify-end">{filters}</div>}
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={showPatient ? 5 : 4} />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="fileText"
          title={filtering ? 'No documents match' : emptyText}
          description={filtering ? 'Try a different search or filter.' : emptyDescription}
          action={!filtering && emptyAction}
        />
      ) : (
        <>
          {/* Desktop table */}
          <table className="hidden w-full text-left text-sm lg:table">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide whitespace-nowrap text-slate-500 uppercase">
                <th className="py-2.5 pr-3 pl-4 font-semibold">Document</th>
                {showPatient && <th className="px-3 py-2.5 font-semibold">Patient</th>}
                <th className="px-3 py-2.5 font-semibold">Report date</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Extracted</th>
                <th className="py-2.5 pr-4 pl-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((d) => (
                <tr
                  key={d.id}
                  onClick={() => setSelectedId(d.id)}
                  className="cursor-pointer transition hover:bg-brand-50/40"
                >
                  <td className="max-w-0 py-3 pr-3 pl-4">
                    <div className="flex items-center gap-3">
                      <CategoryIcon category={d.doc_category} className="size-9" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{d.file_name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {DOC_CATEGORIES[d.doc_category]?.label || 'Other'}
                          {d.file_size ? ` · ${formatFileSize(d.file_size)}` : ''} · Uploaded {relativeDays(d.created_at)}
                        </p>
                      </div>
                    </div>
                  </td>
                  {showPatient && (
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-800">{d.patient_name}</p>
                      {d.patient_code && <p className="text-xs text-slate-500">{d.patient_code}</p>}
                    </td>
                  )}
                  <td className="px-3 py-3 whitespace-nowrap text-slate-700 tabular-nums">{formatDate(d.document_date)}</td>
                  <td className="px-3 py-3">
                    <ProcessingBadge status={d.processing_status} />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <ResultSummary doc={d} />
                  </td>
                  <td className="py-3 pr-4 pl-3">
                    <div className="flex justify-end gap-0.5">
                      <OpenFileButton doc={d} variant="icon" />
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setToDelete(d)
                          }}
                          aria-label={`Delete ${d.file_name}`}
                          title="Delete"
                          className="grid size-8 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Icon name="trash" className="size-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Phones / tablets */}
          <ul className="divide-y divide-slate-100 lg:hidden">
            {rows.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  className="flex w-full cursor-pointer gap-3 px-4 py-3.5 text-left hover:bg-slate-50"
                >
                  <CategoryIcon category={d.doc_category} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-medium text-slate-900">{d.file_name}</p>
                      <ProcessingBadge status={d.processing_status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {showPatient && d.patient_name && <span className="font-medium text-slate-700">{d.patient_name} · </span>}
                      {DOC_CATEGORIES[d.doc_category]?.label || 'Other'} · {formatDate(d.document_date)}
                    </p>
                    <p className="mt-1 text-xs">
                      <ResultSummary doc={d} />
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
            Showing <span className="font-medium text-slate-700">{rows.length}</span> of{' '}
            <span className="font-medium text-slate-700">{docs.length}</span> documents
          </p>
        </>
      )}

      <DocumentDrawer
        doc={selected}
        showPatient={showPatient}
        onClose={() => setSelectedId(null)}
        onChanged={onChanged}
        onDelete={canDelete ? setToDelete : undefined}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        busy={deleting}
        danger
        title="Delete this document?"
        message={
          toDelete &&
          `"${toDelete.file_name}" and the text read from it will be permanently removed. Your doctor will no longer see it. Readings already taken from it stay in your vitals.`
        }
        confirmLabel="Delete document"
      />
    </div>
  )
}

function MetaRow({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children}</dd>
    </div>
  )
}

function SectionTitle({ children }) {
  return <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{children}</h3>
}

/** The text read from a document, loaded on demand (lists do not carry it). */
function ExtractedText({ doc }) {
  const [state, setState] = useState({ text: null, error: '' })
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let current = true
    getDocument(doc.id)
      .then((d) => current && setState({ text: d.ocr_text || '', error: '' }))
      .catch((err) => current && setState({ text: null, error: err.message }))
    return () => {
      current = false
    }
  }, [doc.id])

  async function copy() {
    try {
      await navigator.clipboard.writeText(state.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard blocked (e.g. not https): the text can still be selected by hand.
    }
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <SectionTitle>Extracted text</SectionTitle>
        {state.text && (
          <button type="button" onClick={copy} className="-mt-2 cursor-pointer text-xs font-semibold text-brand-600 hover:text-brand-700">
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
      {isLowConfidence(doc) && (
        <div className="mb-2 flex gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <Icon name="alert" className="mt-0.5 size-4 flex-none text-amber-600" />
          <p>
            <span className="font-semibold">Low confidence ({doc.ocr_confidence}%).</span> This looks like a blurred or
            unclear photo, so the text below is probably wrong in places. Read the original file instead.
          </p>
        </div>
      )}
      {state.error ? (
        <p className="text-rose-600">{state.error}</p>
      ) : state.text === null ? (
        <div className="flex items-center gap-2 text-slate-500">
          <Spinner /> Loading text…
        </div>
      ) : state.text ? (
        <pre className="max-h-80 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-sans text-[0.8rem] leading-relaxed whitespace-pre-wrap text-slate-700">
          {state.text}
        </pre>
      ) : (
        <p className="text-slate-500">No text in this document.</p>
      )}
      <p className="mt-1.5 text-xs text-slate-500">
        {doc.ocr_confidence != null ? `Read by OCR with ${doc.ocr_confidence}% confidence. ` : 'Copied exactly from the file. '}
        Check it against the original file.
      </p>
    </section>
  )
}

/** Sends a processed or failed document to be read again. */
function ReprocessButton({ doc, onChanged }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const failed = doc.processing_status === 'failed'

  async function run() {
    setBusy(true)
    try {
      await reprocessDocument(doc.id)
      toast(failed ? 'Trying again.' : 'Reading the document again.')
      await onChanged?.()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" onClick={run} disabled={busy} className="btn btn-secondary">
      {busy ? <Spinner /> : <Icon name="refresh" className="size-4" />}
      {failed ? 'Retry' : 'Read again'}
    </button>
  )
}

/** Details of one document: metadata and everything the pipeline extracted from it. */
function DocumentDrawer({ doc, showPatient, onClose, onChanged, onDelete }) {
  if (!doc) return null
  const finished = doc.processing_status === 'done' || doc.processing_status === 'failed'
  const tests = labTests(doc)
  const diagnoses = doc.entities?.diagnoses || []
  const medicines = doc.entities?.medicines || []
  const cat = DOC_CATEGORIES[doc.doc_category] || DOC_CATEGORIES.other

  return (
    <Drawer
      open
      onClose={onClose}
      title={doc.file_name}
      subtitle={cat.label}
      footer={
        <>
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(doc)}
              className="btn mr-auto px-3 text-rose-600 hover:bg-rose-50"
            >
              <Icon name="trash" className="size-4" />
              Delete
            </button>
          )}
          {finished && doc.doc_category !== 'chest_xray' && <ReprocessButton doc={doc} onChanged={onChanged} />}
          <OpenFileButton doc={doc} variant="button" />
        </>
      }
    >
      <div className="space-y-6 text-sm">
        <div className="flex items-center gap-3">
          <CategoryIcon category={doc.doc_category} />
          <ProcessingBadge status={doc.processing_status} />
        </div>

        <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 px-3.5">
          {showPatient && doc.patient_name && (
            <MetaRow label="Patient">
              {doc.patient_name}
              {doc.patient_code && <span className="ml-1.5 font-normal text-slate-500">{doc.patient_code}</span>}
            </MetaRow>
          )}
          <MetaRow label="Report date">{formatDate(doc.document_date)}</MetaRow>
          <MetaRow label="Uploaded">{formatDate(doc.created_at)}</MetaRow>
          {doc.file_size ? <MetaRow label="File size">{formatFileSize(doc.file_size)}</MetaRow> : null}
        </dl>

        {doc.processing_status === 'failed' && (
          <div className="flex gap-2.5 rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800">
            <Icon name="alert" className="mt-0.5 size-4 flex-none" />
            <p>{doc.error_message || 'This file could not be read.'}</p>
          </div>
        )}

        {(doc.processing_status === 'uploaded' || doc.processing_status === 'processing') && (
          <div className="flex gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-slate-600">
            <Icon name="clock" className="mt-0.5 size-4 flex-none text-slate-400" />
            <p>This document is still being read. Extracted values will appear here when it is done.</p>
          </div>
        )}

        {doc.xray_finding && (
          <section>
            <SectionTitle>AI finding</SectionTitle>
            <div className="rounded-md border border-slate-200 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-slate-900">{doc.xray_finding.label}</p>
                <span className="text-slate-500 tabular-nums">
                  {Math.round(doc.xray_finding.confidence * 100)}% confidence
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-brand-500"
                  style={{ width: `${Math.round(doc.xray_finding.confidence * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">A suggestion only. The doctor makes the diagnosis.</p>
            </div>
          </section>
        )}

        {tests.length > 0 && (
          <section>
            <SectionTitle>Lab values</SectionTitle>
            <div className="overflow-hidden rounded-md border border-slate-200">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Test</th>
                    <th className="px-3 py-2 text-right font-semibold">Result</th>
                    <th className="px-3 py-2 text-right font-semibold">Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tests.map((t) => {
                    const out = t.flag === 'high' || t.flag === 'low'
                    return (
                      <tr key={t.name}>
                        <td className="px-3 py-2 text-slate-800">{t.name}</td>
                        <td className={`px-3 py-2 text-right tabular-nums ${out ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                          {t.value} <span className="text-xs font-normal text-slate-500">{t.unit}</span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {t.flag === 'high' ? (
                            <span className="text-xs font-semibold text-rose-600">High ↑</span>
                          ) : t.flag === 'low' ? (
                            <span className="text-xs font-semibold text-amber-700">Low ↓</span>
                          ) : (
                            <span className="text-xs text-slate-400">Normal</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {diagnoses.length > 0 && (
          <section>
            <SectionTitle>Diagnoses mentioned</SectionTitle>
            <ul className="flex flex-wrap gap-1.5">
              {diagnoses.map((d) => (
                <li key={d} className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                  {d}
                </li>
              ))}
            </ul>
          </section>
        )}

        {medicines.length > 0 && (
          <section>
            <SectionTitle>Medicines mentioned</SectionTitle>
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {medicines.map((m, i) => (
                <li key={i} className="flex items-center gap-2 px-3 py-2 text-slate-800">
                  <Icon name="pill" className="size-4 text-slate-400" />
                  {typeof m === 'string' ? m : [m.name, m.dose, m.frequency].filter(Boolean).join(' · ')}
                </li>
              ))}
            </ul>
          </section>
        )}

        {doc.processing_status === 'done' && doc.doc_category !== 'chest_xray' && (
          <ExtractedText key={`${doc.id}-${doc.processing_status}`} doc={doc} />
        )}
      </div>
    </Drawer>
  )
}
