import { useState } from 'react'
import Icon from '../common/Icon'
import { Modal } from '../ui'
import { MedicineTable } from '../medical'
import { getPatient } from '../../data/mockData'
import { formatDateTime } from '../../utils/format'

const EMPTY_MED = { name: '', dose: '', frequency: '', duration: '' }

/**
 * Doctor reviews an AI draft: the draft stays read-only on the left (ai_draft is never
 * edited), the doctor's version on the right becomes `final` when approved.
 * Static for now: onDecision(rx) receives the updated prescription.
 */
export default function ReviewPrescriptionModal({ rx, onClose, onDecision }) {
  const patient = getPatient(rx.patient_id)
  const [meds, setMeds] = useState(() => rx.ai_draft.medicines.map((m) => ({ ...m })))
  const [carePlan, setCarePlan] = useState(rx.ai_draft.care_plan)
  const [notes, setNotes] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [error, setError] = useState('')

  const setMed = (i, field) => (e) => setMeds((list) => list.map((m, j) => (j === i ? { ...m, [field]: e.target.value } : m)))

  function approve() {
    const clean = meds.filter((m) => m.name.trim())
    if (!clean.length) return setError('Add at least one medicine, or reject the draft.')
    if (clean.some((m) => !m.dose.trim() || !m.frequency.trim()))
      return setError('Every medicine needs a dose and how often to take it.')
    onDecision({
      ...rx,
      status: 'approved',
      approved_at: new Date().toISOString(),
      final: { medicines: clean, care_plan: carePlan.trim(), doctor_notes: notes.trim() },
    })
  }

  function reject() {
    if (!notes.trim()) return setError('Write a short reason so the decision is recorded.')
    onDecision({ ...rx, status: 'rejected', final: { doctor_notes: notes.trim() } })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="max-w-5xl"
      title="Review AI prescription draft"
      description={`${patient?.full_name} · ${patient?.patient_code} · drafted ${formatDateTime(rx.created_at)}`}
      footer={
        rejecting ? (
          <>
            <button type="button" onClick={() => setRejecting(false)} className="btn btn-secondary">
              Back
            </button>
            <button type="button" onClick={reject} className="btn bg-rose-600 text-white hover:bg-rose-700">
              Reject draft
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setRejecting(true)} className="btn mr-auto px-3 text-rose-600 hover:bg-rose-50">
              Reject
            </button>
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={approve} className="btn btn-primary">
              <Icon name="check" className="size-4" />
              Approve &amp; send
            </button>
          </>
        )
      }
    >
      {error && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <Icon name="alert" className="mt-0.5 size-4 flex-none" />
          {error}
        </p>
      )}

      {patient?.allergies.length > 0 && (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <Icon name="alert" className="mt-0.5 size-4 flex-none" />
          <span>
            <span className="font-semibold">Allergies:</span> {patient.allergies.join(', ')}. Check every
            medicine against them before approving.
          </span>
        </p>
      )}

      {rejecting ? (
        <div>
          <label htmlFor="rx-reason" className="mb-2 block text-base font-medium text-slate-700">
            Reason for rejecting
          </label>
          <textarea
            id="rx-reason"
            rows={4}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value)
              setError('')
            }}
            className="input input-ok"
            placeholder="e.g. Needs clinical examination before treatment."
            autoFocus
          />
          <p className="mt-2 text-sm text-slate-500">The patient will not see this draft.</p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section>
            <h3 className="flex items-center gap-2 text-sm font-bold tracking-wide text-violet-700 uppercase">
              <Icon name="sparkles" className="size-4" />
              AI suggestion (read-only)
            </h3>
            <div className="mt-3">
              <MedicineTable medicines={rx.ai_draft.medicines} />
            </div>
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">{rx.ai_draft.care_plan}</p>
            {rx.ai_draft.sources?.length > 0 && (
              <p className="mt-3 text-sm text-slate-500">
                <span className="font-semibold text-slate-700">Based on:</span> {rx.ai_draft.sources.join(', ')}
              </p>
            )}
          </section>

          <section>
            <h3 className="flex items-center gap-2 text-sm font-bold tracking-wide text-brand-700 uppercase">
              <Icon name="edit" className="size-4" />
              Your prescription
            </h3>
            <div className="mt-3 space-y-2">
              {meds.map((m, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex gap-2">
                    <input
                      value={m.name}
                      onChange={setMed(i, 'name')}
                      placeholder="Medicine"
                      aria-label={`Medicine ${i + 1} name`}
                      className="input input-ok py-2 font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setMeds((list) => list.filter((_, j) => j !== i))}
                      aria-label={`Remove medicine ${i + 1}`}
                      className="btn btn-secondary px-2.5 text-slate-400 hover:text-rose-600"
                    >
                      <Icon name="x" className="size-4" />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <input value={m.dose} onChange={setMed(i, 'dose')} placeholder="Dose" aria-label="Dose" className="input input-ok py-2 text-sm" />
                    <input
                      value={m.frequency}
                      onChange={setMed(i, 'frequency')}
                      placeholder="How often"
                      aria-label="How often"
                      className="input input-ok py-2 text-sm"
                    />
                    <input
                      value={m.duration}
                      onChange={setMed(i, 'duration')}
                      placeholder="For how long"
                      aria-label="Duration"
                      className="input input-ok py-2 text-sm"
                    />
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => setMeds((l) => [...l, { ...EMPTY_MED }])} className="btn btn-secondary w-full">
                <Icon name="plus" className="size-4" />
                Add medicine
              </button>
            </div>

            <label htmlFor="rx-plan" className="mt-4 mb-1.5 block text-sm font-medium text-slate-700">
              Care plan
            </label>
            <textarea id="rx-plan" rows={4} value={carePlan} onChange={(e) => setCarePlan(e.target.value)} className="input input-ok text-sm" />

            <label htmlFor="rx-notes" className="mt-4 mb-1.5 block text-sm font-medium text-slate-700">
              Doctor’s notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea id="rx-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="input input-ok text-sm" />
          </section>
        </div>
      )}
    </Modal>
  )
}
