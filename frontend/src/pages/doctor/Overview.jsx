import { Link } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { Avatar, PageHeader, StatCard } from '../../components/ui'
import { DocumentItem, RiskBadge, SampleDataNote, SectionCard } from '../../components/medical'
import usePrescriptionReview from '../../hooks/usePrescriptionReview'
import { documents, getPatient, patients, prescriptions as allRx, vitals } from '../../data/mockData'
import { firstName, getCurrentUser } from '../../services/authService'
import { ageFrom, formatDateTime, relativeDays } from '../../utils/format'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function DoctorOverview() {
  const user = getCurrentUser()
  const { list: rxList, review, modal } = usePrescriptionReview(allRx)

  const drafts = rxList.filter((r) => r.status === 'draft')
  const flagged = patients.filter((p) => p.risk !== 'low').sort((a, b) => (a.risk === 'high') - (b.risk === 'high')).reverse()
  const recentDocs = [...documents].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4)
  const unverified = vitals.filter((v) => !v.verified).length

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        title={`${greeting()}, Dr. ${firstName(user) || ''}`.trim()}
        description={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        actions={
          <Link to="/doctor/patients" className="btn btn-primary">
            <Icon name="users" className="size-4" />
            My patients
          </Link>
        }
      />

      <SampleDataNote />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon="users" label="Assigned patients" value={patients.length} hint="Active care assignments" />
        <StatCard icon="pill" tone="amber" label="Drafts to review" value={drafts.length} hint="AI prescriptions awaiting you" />
        <StatCard icon="alert" tone="violet" label="Risk flags" value={flagged.length} hint="Patients with new findings" />
        <StatCard icon="activity" tone="green" label="Values to verify" value={unverified} hint="Read from reports by AI" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <SectionCard
          className="lg:col-span-3"
          title="Prescriptions awaiting review"
          description="AI drafts never reach a patient until you approve them"
          action={
            <Link to="/doctor/prescriptions" className="text-base font-semibold text-brand-600 hover:text-brand-700">
              View all
            </Link>
          }
        >
          {drafts.length === 0 ? (
            <p className="px-5 py-10 text-center text-slate-500">You are all caught up.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {drafts.map((rx) => {
                const p = getPatient(rx.patient_id)
                return (
                  <li key={rx.id} className="flex items-center gap-3 px-5 py-4">
                    <Avatar name={p.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{p.full_name}</p>
                      <p className="truncate text-sm text-slate-500">
                        {rx.ai_draft.medicines.length} medicines suggested · {formatDateTime(rx.created_at)}
                      </p>
                    </div>
                    <button type="button" onClick={() => review(rx)} className="btn btn-primary px-3.5 py-2 text-sm">
                      Review
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard className="lg:col-span-2" title="Needs attention" description="Risk flags from recent records">
          <ul className="divide-y divide-slate-100">
            {flagged.map((p) => (
              <li key={p.id}>
                <Link to={`/doctor/patients/${p.id}`} className="block px-5 py-4 hover:bg-slate-50">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold text-slate-900">{p.full_name}</p>
                    <RiskBadge level={p.risk} />
                  </div>
                  <p className="text-sm text-slate-500">
                    {ageFrom(p.dob)} yrs · {p.chronic_conditions.join(', ') || 'No chronic conditions'}
                  </p>
                  <ul className="mt-1.5 space-y-0.5">
                    {p.flags.map((f) => (
                      <li key={f} className="flex gap-1.5 text-sm text-slate-700">
                        <span className="mt-2 size-1 flex-none rounded-full bg-slate-400" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <SectionCard
        title="Recently uploaded"
        description="New documents from your patients"
        action={
          <Link to="/doctor/documents" className="text-base font-semibold text-brand-600 hover:text-brand-700">
            All documents
          </Link>
        }
      >
        <ul className="divide-y divide-slate-100">
          {recentDocs.map((d) => (
            <DocumentItem key={d.id} doc={d} patientName={`${getPatient(d.patient_id).full_name} · ${relativeDays(d.created_at)}`} />
          ))}
        </ul>
      </SectionCard>

      {modal}
    </div>
  )
}
