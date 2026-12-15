// Building blocks shared by the doctor and patient dashboards.
import { useState } from 'react'
import Icon from '../common/Icon'
import { Badge, Card, Spinner } from '../ui'
import { DOC_CATEGORIES, VITAL_TYPES } from '../../config/records'
import { useToast } from '../../context/ToastContext'
import { openDocumentFile } from '../../services/recordsService'
import { formatDate } from '../../utils/format'

/** Marks a part of a page that still shows sample data instead of live records. */
export function SampleDataNote({
  children = 'Prescriptions and risk flags will appear here once those features are connected.',
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600">
      <Icon name="info" className="mt-0.5 size-4 flex-none text-slate-400" />
      <p>
        <span className="font-semibold text-slate-800">Preview with sample data.</span> {children}
      </p>
    </div>
  )
}

const PROCESSING = {
  uploaded: { tone: 'gray', label: 'Queued' },
  processing: { tone: 'blue', label: 'Reading…' },
  done: { tone: 'green', label: 'Processed' },
  failed: { tone: 'red', label: 'Failed' },
}

export function ProcessingBadge({ status }) {
  const s = PROCESSING[status] || PROCESSING.uploaded
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  )
}

const RISK = {
  high: { tone: 'red', label: 'High risk', icon: 'alert' },
  medium: { tone: 'amber', label: 'Watch', icon: 'alert' },
  low: { tone: 'green', label: 'Stable', icon: 'checkCircle' },
}

export function RiskBadge({ level }) {
  const r = RISK[level] || RISK.low
  return (
    <Badge tone={r.tone}>
      <Icon name={r.icon} className="size-3.5" />
      {r.label}
    </Badge>
  )
}

const RX = {
  draft: { tone: 'amber', label: 'Awaiting review' },
  approved: { tone: 'green', label: 'Approved' },
  rejected: { tone: 'gray', label: 'Rejected' },
}

export function RxStatusBadge({ status }) {
  const r = RX[status] || RX.draft
  return (
    <Badge tone={r.tone} dot>
      {r.label}
    </Badge>
  )
}

export function CategoryIcon({ category, className = 'size-10' }) {
  const c = DOC_CATEGORIES[category] || DOC_CATEGORIES.other
  return (
    <span className={`grid flex-none place-items-center rounded-md border border-brand-100 bg-brand-50 text-brand-700 ${className}`}>
      <Icon name={c.icon} className="size-5" />
    </span>
  )
}

/**
 * Opens the stored file in a new tab (the request carries the login token).
 * variant: 'link' (text link), 'icon' (square icon button) or 'button' (secondary button).
 */
export function OpenFileButton({ doc, variant = 'link' }) {
  const toast = useToast()
  const [opening, setOpening] = useState(false)

  async function open() {
    setOpening(true)
    try {
      await openDocumentFile(doc)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setOpening(false)
    }
  }

  const icon = opening ? <Spinner /> : <Icon name="eye" className="size-4" />
  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          open()
        }}
        disabled={opening}
        aria-label={`Open ${doc.file_name}`}
        title="Open file"
        className="grid size-8 cursor-pointer place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
      >
        {icon}
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={open}
      disabled={opening}
      className={
        variant === 'button'
          ? 'btn btn-secondary'
          : 'inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-60'
      }
    >
      {icon}
      Open file
    </button>
  )
}

/** One document row: category, file, report date, processing state and what was extracted. */
export function DocumentItem({ doc, patientName, onOpen }) {
  const cat = DOC_CATEGORIES[doc.doc_category] || DOC_CATEGORIES.other
  const tests = doc.entities?.lab_tests || []
  return (
    <li className="flex gap-3 px-5 py-4">
      <CategoryIcon category={doc.doc_category} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{doc.file_name}</p>
            <p className="text-sm text-slate-500">
              {patientName && <span className="font-medium text-slate-700">{patientName} · </span>}
              {cat.label} · Report date {formatDate(doc.document_date)}
            </p>
          </div>
          <ProcessingBadge status={doc.processing_status} />
        </div>

        {doc.processing_status === 'failed' && doc.error_message && (
          <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{doc.error_message}</p>
        )}

        {tests.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tests.map((t) => (
              <span
                key={t.name}
                className={`rounded-md px-2 py-1 text-xs font-medium ${
                  t.flag === 'high' || t.flag === 'low' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {t.name}: <span className="font-bold tabular-nums">{t.value}</span> {t.unit}
                {t.flag === 'high' && ' ↑'}
                {t.flag === 'low' && ' ↓'}
              </span>
            ))}
          </div>
        )}

        {doc.xray_finding && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-violet-50 px-2 py-1 text-xs font-medium text-violet-800">
            <Icon name="scan" className="size-3.5" />
            AI finding: {doc.xray_finding.label} ({Math.round(doc.xray_finding.confidence * 100)}% confidence)
          </p>
        )}

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <OpenFileButton doc={doc} />
          {onOpen && doc.processing_status === 'done' && (
            <button
              type="button"
              onClick={() => onOpen(doc)}
              className="cursor-pointer text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              View extracted text
            </button>
          )}
        </div>
      </div>
    </li>
  )
}

/** Latest value tile for one vital type. */
export function VitalTile({ vital, type }) {
  const meta = VITAL_TYPES[type]
  const value = vital ? (type === 'bp' ? `${vital.value}/${vital.value_2}` : vital.value) : '—'
  const high =
    vital &&
    ((type === 'bp' && (vital.value >= 140 || vital.value_2 >= 90)) ||
      (type === 'blood_sugar' && vital.value >= 126) ||
      (type === 'hba1c' && vital.value >= 6.5) ||
      (type === 'spo2' && vital.value < 95))
  return (
    <Card className="relative overflow-hidden p-4">
      <span className={`absolute inset-y-0 left-0 w-1 ${high ? 'bg-rose-500' : 'bg-brand-500'}`} aria-hidden="true" />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{meta.label}</p>
        <Icon name={meta.icon} className="size-4 text-slate-400" />
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value} <span className="text-sm font-medium text-slate-500">{vital && meta.unit}</span>
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
        {vital ? formatDate(vital.measured_at) : 'No reading'}
        {high && (
          <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
            <Icon name="alert" className="size-3.5" />
            Above range
          </span>
        )}
        {vital && !vital.verified && <span className="font-medium text-amber-700">Unverified</span>}
      </div>
    </Card>
  )
}

/** Medicines list for AI drafts and approved prescriptions: cards on phones, a table from `sm` up. */
export function MedicineTable({ medicines = [] }) {
  if (!medicines.length) return <p className="text-sm text-slate-500">No medicines.</p>
  return (
    <>
      <ul className="space-y-2 sm:hidden">
        {medicines.map((m, i) => (
          <li key={`${m.name}-${i}`} className="rounded-md border border-slate-200 p-3">
            <p className="flex items-center gap-2 font-semibold text-slate-900">
              <Icon name="pill" className="size-4 text-brand-500" />
              {m.name} <span className="font-medium text-slate-600">{m.dose}</span>
            </p>
            <p className="mt-1 text-sm text-slate-600">{m.frequency}</p>
            {m.duration && <p className="text-sm text-slate-500">For {m.duration}</p>}
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-md border border-slate-200 sm:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 font-semibold">Medicine</th>
              <th className="px-3 py-2 font-semibold">Dose</th>
              <th className="px-3 py-2 font-semibold">How often</th>
              <th className="px-3 py-2 font-semibold">For</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {medicines.map((m, i) => (
              <tr key={`${m.name}-${i}`}>
                <td className="px-3 py-2.5 font-semibold text-slate-900">{m.name}</td>
                <td className="px-3 py-2.5 text-slate-700">{m.dose}</td>
                <td className="px-3 py-2.5 text-slate-700">{m.frequency}</td>
                <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">{m.duration}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function TagList({ items, empty = 'None recorded', tone = 'gray' }) {
  if (!items?.length) return <p className="text-sm text-slate-500">{empty}</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <Badge key={t} tone={tone}>
          {t}
        </Badge>
      ))}
    </div>
  )
}

export function SectionCard({ title, description, action, children, className = '' }) {
  return (
    <Card className={className}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[0.95rem] font-semibold text-slate-900">{title}</h2>
          {description && <p className="text-sm text-slate-500">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

/** Vertical timeline of events (documents, vitals, prescriptions). */
export function Timeline({ events }) {
  if (!events.length) return <p className="px-5 py-10 text-center text-slate-500">Nothing on the timeline yet.</p>
  return (
    <ol className="relative space-y-6 px-5 py-5">
      <span className="absolute top-7 bottom-7 left-[2.375rem] w-px bg-slate-200" aria-hidden="true" />
      {events.map((e) => (
        <li key={e.id} className="relative flex gap-4">
          <span
            className={`relative z-10 grid size-9 flex-none place-items-center rounded-full ring-4 ring-white ${
              e.warn ? 'bg-rose-50 text-rose-600' : e.kind === 'prescription' ? 'bg-health-50 text-health-600' : 'bg-brand-50 text-brand-600'
            }`}
          >
            <Icon name={e.icon} className="size-4" />
          </span>
          <div className="min-w-0 pt-1">
            <p className="text-sm text-slate-500">{formatDate(e.date)}</p>
            <p className="font-semibold text-slate-900">{e.title}</p>
            <p className="text-sm break-words text-slate-600">{e.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
