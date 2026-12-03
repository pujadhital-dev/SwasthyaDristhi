import { useState } from 'react'
import Icon from '../common/Icon'
import { useToast } from '../../context/ToastContext'
import { VITAL_TYPES, vitalsFor } from '../../data/mockData'
import { formatDate } from '../../utils/format'

/**
 * Values the AI read from reports (vitals.source = "extracted", verified = false).
 * The doctor confirms each one before it counts in trends and risk flags.
 */
export default function VerifyVitalsList({ patientId }) {
  const toast = useToast()
  const [rows, setRows] = useState(() => vitalsFor(patientId).filter((v) => !v.verified))

  if (!rows.length) return <p className="px-5 py-6 text-sm text-slate-500">All extracted values are verified.</p>

  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((v) => (
        <li key={v.id} className="flex items-center gap-3 px-5 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900">
              {VITAL_TYPES[v.type].label}:{' '}
              <span className="tabular-nums">{v.type === 'bp' ? `${v.value}/${v.value_2}` : v.value}</span> {v.unit}
            </p>
            <p className="text-sm text-slate-500">Read from a report · {formatDate(v.measured_at)}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRows((r) => r.filter((x) => x.id !== v.id))
              toast('Value confirmed.')
            }}
            className="btn btn-secondary px-3 py-1.5 text-sm"
          >
            <Icon name="check" className="size-4" />
            Confirm
          </button>
        </li>
      ))}
    </ul>
  )
}
