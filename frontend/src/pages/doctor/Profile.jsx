import { Avatar, Card, PageHeader } from '../../components/ui'
import Icon from '../../components/common/Icon'
import { getCurrentUser } from '../../services/authService'
import { formatDate } from '../../utils/format'

function Row({ label, value }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-base font-medium break-words text-slate-900 sm:text-right">{value || '—'}</dd>
    </div>
  )
}

/** The doctor's own account (users + doctor_profiles). Details are managed by the Super Admin. */
export default function DoctorProfile() {
  const user = getCurrentUser()
  const p = user?.profile || {}
  return (
    <div className="space-y-6">
      <PageHeader title="My profile" description="Your account and registration details" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 text-center">
          <Avatar name={user?.full_name || 'Doctor'} size="size-20" className="mx-auto text-2xl" />
          <p className="mt-4 text-xl font-bold text-slate-900">Dr. {user?.full_name}</p>
          <p className="text-slate-500">{p.specialty || 'Doctor'}</p>
          {p.nmc_number && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-health-50 px-3 py-1 text-sm font-semibold text-health-700">
              <Icon name="checkCircle" className="size-4" />
              NMC {p.nmc_number}
            </p>
          )}
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-[0.95rem] font-semibold text-slate-900">Details</h2>
          <dl className="mt-2 divide-y divide-slate-100">
            <Row label="Full name" value={user?.full_name} />
            <Row label="Email" value={user?.email} />
            <Row label="Phone" value={user?.phone} />
            <Row label="NMC number" value={p.nmc_number} />
            <Row label="Specialty" value={p.specialty} />
            <Row label="Qualification" value={p.qualification} />
            <Row label="Member since" value={formatDate(user?.created_at)} />
          </dl>
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            <Icon name="shield" className="mt-0.5 size-4 flex-none text-slate-400" />
            To change these details, contact the Super Admin.
          </p>
        </Card>
      </div>
    </div>
  )
}
