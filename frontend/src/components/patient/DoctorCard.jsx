import Icon from '../common/Icon'
import { Avatar, Card } from '../ui'
import { formatDate } from '../../utils/format'

/** The doctor assigned to the patient (active care assignment), or a waiting notice. */
export default function DoctorCard({ doctor }) {
  if (!doctor) {
    return (
      <Card className="p-5">
        <p className="text-sm font-semibold text-slate-500">Your doctor</p>
        <div className="mt-3 flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-amber-900">
          <Icon name="clock" className="mt-0.5 size-5 flex-none" />
          <p className="text-sm">A doctor will be assigned to you soon. You can already upload your records.</p>
        </div>
      </Card>
    )
  }
  return (
    <Card className="p-5">
      <p className="text-sm font-semibold text-slate-500">Your doctor</p>
      <div className="mt-3 flex items-center gap-3">
        <Avatar name={doctor.full_name} size="size-12" />
        <div className="min-w-0">
          <p className="truncate font-bold text-slate-900">Dr. {doctor.full_name}</p>
          <p className="truncate text-sm text-slate-500">{doctor.specialty}</p>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Qualification</dt>
          <dd className="text-right font-medium text-slate-800">{doctor.qualification}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">NMC number</dt>
          <dd className="font-medium text-slate-800">{doctor.nmc_number}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Since</dt>
          <dd className="font-medium text-slate-800">{formatDate(doctor.assigned_at)}</dd>
        </div>
      </dl>
    </Card>
  )
}
