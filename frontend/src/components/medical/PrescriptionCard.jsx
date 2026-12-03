import Icon from '../common/Icon'
import { Card } from '../ui'
import { MedicineTable, RxStatusBadge } from '.'
import { formatDateTime } from '../../utils/format'

/**
 * One prescription. Doctors see drafts (with a Review button) and rejected ones;
 * patients are only ever given approved prescriptions (`final`).
 */
export default function PrescriptionCard({ rx, onReview, patientName, showAiLabel = true }) {
  const body = rx.final?.medicines ? rx.final : rx.ai_draft
  const title =
    rx.status === 'approved' ? 'Approved prescription' : rx.status === 'draft' ? 'AI draft' : 'Rejected draft'

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold text-slate-900">
            {rx.status === 'draft' && showAiLabel && <Icon name="sparkles" className="size-4 text-violet-600" />}
            {patientName || title}
          </p>
          <p className="text-sm text-slate-500">
            {rx.status === 'approved'
              ? `Approved ${formatDateTime(rx.approved_at)}${rx.doctor_name ? ` by Dr. ${rx.doctor_name}` : ''}`
              : `Drafted ${formatDateTime(rx.created_at)}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RxStatusBadge status={rx.status} />
          {rx.status === 'draft' && onReview && (
            <button type="button" onClick={() => onReview(rx)} className="btn btn-primary px-3.5 py-2 text-sm">
              Review
            </button>
          )}
        </div>
      </div>

      {rx.status !== 'rejected' && (
        <div className="mt-4">
          <MedicineTable medicines={body.medicines} />
          {body.care_plan && (
            <div className="mt-3 rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">Care plan</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{body.care_plan}</p>
            </div>
          )}
        </div>
      )}

      {rx.final?.doctor_notes && (
        <p className="mt-3 text-sm text-slate-600">
          <span className="font-semibold text-slate-800">Doctor’s note: </span>
          {rx.final.doctor_notes}
        </p>
      )}
    </Card>
  )
}
