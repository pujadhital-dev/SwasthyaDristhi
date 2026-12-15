import { useState } from 'react'
import Icon from '../../components/common/Icon'
import TagInput from '../../components/common/TagInput'
import { Avatar, Card, Field, PageHeader } from '../../components/ui'
import { TagList } from '../../components/medical'
import { useToast } from '../../context/ToastContext'
import { getCurrentUser } from '../../services/authService'
import { ageFrom, BLOOD_GROUPS, formatDate, genderLabel } from '../../utils/format'

const COMMON_ALLERGIES = ['Penicillin', 'Sulfa drugs', 'Aspirin', 'Ibuprofen', 'Peanuts', 'Dust']
const COMMON_CONDITIONS = ['Type 2 diabetes', 'Hypertension', 'Asthma', 'Thyroid disorder', 'Heart disease']

function Row({ label, value }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-base font-medium break-words text-slate-900 sm:text-right">{value || '—'}</dd>
    </div>
  )
}

/** The patient's own details (users + patient_profiles). Health info editing is local for now. */
export default function PatientProfile() {
  const user = getCurrentUser()
  const p = user?.profile || {}
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [health, setHealth] = useState({
    blood_group: p.blood_group || '',
    allergies: p.allergies || [],
    chronic_conditions: p.chronic_conditions || [],
  })
  const [draft, setDraft] = useState(health)

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" description="Your account and health details" />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 text-center">
          <Avatar name={user?.full_name || 'Patient'} size="size-20" className="mx-auto text-2xl" />
          <p className="mt-4 text-xl font-bold text-slate-900">{user?.full_name}</p>
          {p.patient_code && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 font-mono text-sm font-semibold text-brand-700">
              {p.patient_code}
            </p>
          )}
          <p className="mt-3 text-sm text-slate-500">Show this ID at the clinic so staff can find your records.</p>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h2 className="text-[0.95rem] font-semibold text-slate-900">Personal details</h2>
            <dl className="mt-2 divide-y divide-slate-100">
              <Row label="Full name" value={user?.full_name} />
              <Row label="Email" value={user?.email} />
              <Row label="Mobile" value={user?.phone} />
              <Row label="Date of birth" value={p.dob && `${formatDate(p.dob)} (${ageFrom(p.dob)} yrs)`} />
              <Row label="Gender" value={genderLabel(p.gender)} />
              <Row label="Member since" value={formatDate(user?.created_at)} />
            </dl>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[0.95rem] font-semibold text-slate-900">Health information</h2>
              {!editing && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(health)
                    setEditing(true)
                  }}
                  className="btn btn-secondary px-3.5 py-2 text-sm"
                >
                  <Icon name="edit" className="size-4" />
                  Edit
                </button>
              )}
            </div>

            {editing ? (
              <div className="mt-4 space-y-4">
                <Field id="pf-blood" label="Blood group" optional>
                  <select
                    id="pf-blood"
                    value={draft.blood_group}
                    onChange={(e) => setDraft({ ...draft, blood_group: e.target.value })}
                    className="input input-ok sm:w-48"
                  >
                    <option value="">Not known</option>
                    {BLOOD_GROUPS.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </Field>
                <Field id="pf-allergies" label="Allergies" optional hint="Press Enter after each one.">
                  <TagInput
                    id="pf-allergies"
                    value={draft.allergies}
                    onChange={(allergies) => setDraft({ ...draft, allergies })}
                    placeholder="e.g. Penicillin"
                    suggestions={COMMON_ALLERGIES}
                  />
                </Field>
                <Field id="pf-conditions" label="Long-term conditions" optional>
                  <TagInput
                    id="pf-conditions"
                    value={draft.chronic_conditions}
                    onChange={(chronic_conditions) => setDraft({ ...draft, chronic_conditions })}
                    placeholder="e.g. Hypertension"
                    suggestions={COMMON_CONDITIONS}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditing(false)} className="btn btn-secondary">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHealth(draft)
                      setEditing(false)
                      toast('Health information updated.')
                    }}
                    className="btn btn-primary"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <dl className="mt-2 divide-y divide-slate-100">
                <Row label="Blood group" value={health.blood_group || 'Not known'} />
                <div className="py-3">
                  <dt className="mb-1.5 text-sm text-slate-500">Allergies</dt>
                  <dd>
                    <TagList items={health.allergies} tone="red" empty="No known allergies" />
                  </dd>
                </div>
                <div className="py-3">
                  <dt className="mb-1.5 text-sm text-slate-500">Long-term conditions</dt>
                  <dd>
                    <TagList items={health.chronic_conditions} tone="blue" />
                  </dd>
                </div>
              </dl>
            )}
          </Card>

          <Card className="flex items-start gap-3 p-5">
            <Icon name={p.consent_given ? 'checkCircle' : 'alert'} className={`mt-0.5 size-5 flex-none ${p.consent_given ? 'text-health-600' : 'text-amber-600'}`} />
            <div>
              <p className="font-semibold text-slate-900">Consent to share records with my doctor</p>
              <p className="text-sm text-slate-500">
                {p.consent_given
                  ? 'Given when you created your account. Your assigned doctor can see your records.'
                  : 'Not given. Your doctor cannot see your records yet.'}
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
