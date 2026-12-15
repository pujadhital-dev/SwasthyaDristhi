import { useState } from 'react'
import Icon from '../common/Icon'
import { Field, Modal, Spinner } from '../ui'
import { VITAL_TYPES } from '../../config/records'
import { addVital } from '../../services/recordsService'

const todayISO = () => new Date().toLocaleDateString('en-CA')

// Plausible ranges, to catch typing mistakes (not medical limits).
const RANGES = {
  bp: [60, 260],
  bp2: [30, 160],
  blood_sugar: [20, 600],
  hba1c: [3, 20],
  pulse: [25, 250],
  weight: [2, 300],
  spo2: [50, 100],
}

/**
 * Patient enters a reading by hand (POST /api/patient/vitals/, source "manual").
 * The same ranges are checked again by the server. onSaved receives the saved reading.
 */
export default function AddVitalModal({ onClose, onSaved }) {
  const [type, setType] = useState('bp')
  const [value, setValue] = useState('')
  const [value2, setValue2] = useState('')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const meta = VITAL_TYPES[type]

  async function submit(e) {
    e.preventDefault()
    if (saving) return
    const v = Number(value)
    const v2 = Number(value2)
    const [lo, hi] = RANGES[type]
    if (!value || Number.isNaN(v) || v < lo || v > hi) return setError(`Enter a value between ${lo} and ${hi}.`)
    if (type === 'bp') {
      const [lo2, hi2] = RANGES.bp2
      if (!value2 || Number.isNaN(v2) || v2 < lo2 || v2 > hi2) return setError(`Enter the lower number (diastolic), ${lo2}–${hi2}.`)
      if (v2 >= v) return setError('The upper number (systolic) must be higher than the lower one.')
    }
    if (!date || date > todayISO()) return setError('Choose a date that is not in the future.')
    setError('')
    setSaving(true)
    try {
      onSaved(await addVital({ type, value: v, value_2: type === 'bp' ? v2 : null, measured_at: date }))
    } catch (err) {
      setError(Object.values(err.fields || {})[0] || err.message)
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      size="max-w-md"
      title="Add a reading"
      description="Record a measurement you took at home or a clinic."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" form="vital-form" disabled={saving} className="btn btn-primary">
            {saving ? <Spinner /> : <Icon name="check" className="size-4" />}
            {saving ? 'Saving…' : 'Save reading'}
          </button>
        </>
      }
    >
      <form id="vital-form" onSubmit={submit} noValidate className="space-y-4">
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            <Icon name="alert" className="mt-0.5 size-4 flex-none" />
            {error}
          </p>
        )}
        <Field id="vt-type" label="Measurement">
          <select
            id="vt-type"
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setError('')
            }}
            className="input input-ok"
          >
            {Object.entries(VITAL_TYPES).map(([id, t]) => (
              <option key={id} value={id}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>

        {type === 'bp' ? (
          <div className="grid grid-cols-2 gap-3">
            <Field id="vt-sys" label="Upper (systolic)">
              <input id="vt-sys" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="120" className="input input-ok" />
            </Field>
            <Field id="vt-dia" label="Lower (diastolic)">
              <input id="vt-dia" inputMode="numeric" value={value2} onChange={(e) => setValue2(e.target.value)} placeholder="80" className="input input-ok" />
            </Field>
          </div>
        ) : (
          <Field id="vt-value" label={`Value (${meta.unit})`} hint={meta.normal && `Usual range: ${meta.normal} ${meta.unit}`}>
            <input id="vt-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="input input-ok" />
          </Field>
        )}

        <Field id="vt-date" label="Date measured">
          <input id="vt-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} className="input input-ok" />
        </Field>
      </form>
    </Modal>
  )
}
