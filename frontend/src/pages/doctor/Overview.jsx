import { Link } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { Avatar, ErrorState, PageHeader, StatCard, TableSkeleton } from '../../components/ui'
import { DocumentItem, SampleDataNote, SectionCard } from '../../components/medical'
import useApi from '../../hooks/useApi'
import usePrescriptionReview from '../../hooks/usePrescriptionReview'
import { getPatient, prescriptions as allRx } from '../../data/mockData'
import { firstName, getCurrentUser } from '../../services/authService'
import { listDoctorDocuments, listMyPatients } from '../../services/recordsService'
import { formatDateTime, relativeDays } from '../../utils/format'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function DoctorOverview() {
  const user = getCurrentUser()
  // Prescriptions are still sample data until the prescriptions API exists.
  const { list: rxList, review, modal } = usePrescriptionReview(allRx)
  const { data, loading, error, reload } = useApi(async () => {
    const [patients, documents] = await Promise.all([listMyPatients(), listDoctorDocuments()])
    return { patients, documents }
  }, [])

  const patients = data?.patients || []
  const drafts = rxList.filter((r) => r.status === 'draft')
  const toVerify = patients.filter((p) => p.unverified_count > 0)
  const unverifiedTotal = patients.reduce((sum, p) => sum + p.unverified_count, 0)
  const recentDocs = (data?.documents || []).slice(0, 4)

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

      {error && (
        <SectionCard title="Your patients">
          <ErrorState message={error} onRetry={reload} />
        </SectionCard>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon="users" label="Assigned patients" value={patients.length} loading={loading && !data} hint="Active care assignments" />
        <StatCard icon="activity" tone="green" label="Values to verify" value={unverifiedTotal} loading={loading && !data} hint="Read from reports by AI" />
        <StatCard icon="fileText" tone="violet" label="Documents" value={data?.documents.length ?? 0} loading={loading && !data} hint="Uploaded by your patients" />
        <StatCard icon="pill" tone="amber" label="Drafts to review" value={drafts.length} hint="Sample data" />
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
          <div className="px-5 pt-4">
            <SampleDataNote>AI prescription drafts are not connected yet.</SampleDataNote>
          </div>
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

        <SectionCard className="lg:col-span-2" title="Needs attention" description="Patients with report values to verify">
          {loading && !data ? (
            <TableSkeleton rows={3} cols={2} />
          ) : toVerify.length === 0 ? (
            <p className="px-5 py-10 text-center text-slate-500">Nothing needs your attention.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {toVerify.map((p) => (
                <li key={p.id}>
                  <Link to={`/doctor/patients/${p.id}`} className="block px-5 py-4 hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold text-slate-900">{p.full_name}</p>
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                        {p.unverified_count} to verify
                      </span>
                    </div>
                    <p className="text-sm text-slate-500">
                      {p.age} yrs · {p.chronic_conditions.join(', ') || 'No chronic conditions'}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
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
        {loading && !data ? (
          <TableSkeleton rows={3} cols={3} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentDocs.map((d) => (
              <DocumentItem key={d.id} doc={d} patientName={`${d.patient_name} · ${relativeDays(d.created_at)}`} />
            ))}
            {recentDocs.length === 0 && <li className="px-5 py-10 text-center text-slate-500">No uploads yet.</li>}
          </ul>
        )}
      </SectionCard>

      {modal}
    </div>
  )
}
