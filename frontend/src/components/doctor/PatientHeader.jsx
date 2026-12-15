import { Avatar, Card } from '../ui'
import { RiskBadge, TagList } from '../medical'
import { ageFrom, formatDate, genderLabel } from '../../utils/format'

/** Top card of a patient's record: identity, contact, allergies and conditions. */
export default function PatientHeader({ patient }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start gap-4">
        <Avatar name={patient.full_name} size="size-12 sm:size-14" className="sm:text-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{patient.full_name}</h1>
            {patient.risk && <RiskBadge level={patient.risk} />}
          </div>
          <p className="mt-0.5 text-sm text-slate-500 sm:text-base">
            {patient.patient_code} · {ageFrom(patient.dob)} yrs · {genderLabel(patient.gender)} · Blood{' '}
            {patient.blood_group || '—'}
          </p>
          <p className="mt-0.5 text-sm break-words text-slate-500">
            {patient.phone} · {patient.email}
          </p>
          <p className="text-sm text-slate-500">Under your care since {formatDate(patient.assigned_at)}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-sm font-semibold text-slate-700">Allergies</p>
          <TagList items={patient.allergies} tone="red" empty="No known allergies" />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-slate-700">Chronic conditions</p>
          <TagList items={patient.chronic_conditions} tone="blue" />
        </div>
      </div>
    </Card>
  )
}
