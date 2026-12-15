// Document library used by the doctor "Documents" page and the patient "My records" page:
// status summary, toolbar (search + filters), table on desktop / cards on phones, and a details drawer.
import { useMemo, useState } from 'react'
import Icon from '../common/Icon'
import { Drawer, EmptyState, ErrorState, TableSkeleton } from '../ui'
import { CategoryIcon, OpenFileButton, ProcessingBadge } from './index'
import { DOC_CATEGORIES } from '../../config/records'
import { formatDate, formatFileSize, relativeDays } from '../../utils/format'

// Status chips: "In progress" groups queued + reading.
const STATUS_FILTERS = [
  { id: '', label: 'All' },
  { id: 'done', label: 'Processed', match: (s) => s === 'done', dot: 'bg-health-500' },
  { id: 'pending', label: 'In progress', match: (s) => s === 'uploaded' || s === 'processing', dot: 'bg-brand-400' },
  { id: 'failed', label: 'Failed', match: (s) => s === 'failed', dot: 'bg-rose-500' },
]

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
  if (!tests.length) return <span className="text-slate-400">No values found</span>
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
  showPatient = false,
  filters,
  hasServerFilters = false,
  emptyText = 'No documents yet',
  emptyDescription,
  emptyAction,
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState(null)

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
                  onClick={() => setSelected(d)}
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
                    <div className="flex justify-end">
                      <OpenFileButton doc={d} variant="icon" />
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
                  onClick={() => setSelected(d)}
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

      <DocumentDrawer doc={selected} showPatient={showPatient} onClose={() => setSelected(null)} />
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

/** Details of one document: metadata and everything the pipeline extracted from it. */
function DocumentDrawer({ doc, showPatient, onClose }) {
  if (!doc) return null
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
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Close
          </button>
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

        {doc.processing_status === 'done' && !tests.length && !doc.xray_finding && !diagnoses.length && !medicines.length && (
          <p className="text-slate-500">Nothing structured was found in this document. Open the file to read it.</p>
        )}
      </div>
    </Drawer>
  )
}
