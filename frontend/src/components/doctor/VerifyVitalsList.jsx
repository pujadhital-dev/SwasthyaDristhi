import { useState } from 'react'
import Icon from '../common/Icon'
import { Spinner } from '../ui'
import { useToast } from '../../context/ToastContext'
import { VITAL_TYPES } from '../../config/records'
import { verifyVital } from '../../services/recordsService'
import { formatDate } from '../../utils/format'
import { formatVitalValue, unverified } from '../../utils/records'

/**
 * Values the AI read from reports (vitals.source = "extracted", verified = false).
 * The doctor confirms each one before it counts in trends and risk flags.
 * onVerified(vital) receives the updated reading from the API.
 */
export default function VerifyVitalsList({ vitals, onVerified }) {
  const toast = useToast()
  const [busyId, setBusyId] = useState(null)
  const rows = unverified(vitals)

  async function confirm(v) {
    setBusyId(v.id)
    try {
      onVerified(await verifyVital(v.id))
      toast('Value confirmed.')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (!rows.length) return <p className="px-5 py-6 text-sm text-slate-500">All extracted values are verified.</p>

  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((v) => (
        <li key={v.id} className="flex items-center gap-3 px-5 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900">
              {VITAL_TYPES[v.type].label}: <span className="tabular-nums">{formatVitalValue(v)}</span> {v.unit}
            </p>
            <p className="text-sm text-slate-500">Read from a report · {formatDate(v.measured_at)}</p>
          </div>
          <button
            type="button"
            onClick={() => confirm(v)}
            disabled={busyId !== null}
            className="btn btn-secondary px-3 py-1.5 text-sm"
          >
            {busyId === v.id ? <Spinner /> : <Icon name="check" className="size-4" />}
            Confirm
          </button>
        </li>
      ))}
    </ul>
  )
}
