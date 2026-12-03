import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { PageHeader } from '../../components/ui'
import DoctorCard from '../../components/patient/DoctorCard'
import UploadDocumentModal from '../../components/patient/UploadDocumentModal'
import { DocumentItem, MedicineTable, SampleDataNote, SectionCard, VitalTile } from '../../components/medical'
import { useToast } from '../../context/ToastContext'
import { assignedDoctor, documentsFor, latestVitals, ME, prescriptionsFor } from '../../data/mockData'
import { firstName, getCurrentUser } from '../../services/authService'
import { formatDate } from '../../utils/format'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function PatientOverview() {
  const user = getCurrentUser()
  const toast = useToast()
  const [uploading, setUploading] = useState(false)
  const [docs, setDocs] = useState(() => documentsFor(ME))
  const latest = latestVitals(ME)
  const current = prescriptionsFor(ME).find((r) => r.status === 'approved')
  const code = user?.profile?.patient_code

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        title={`${greeting()}, ${firstName(user) || 'there'}`}
        description={code ? `Patient ID ${code}` : 'Your health records in one place'}
        actions={
          <button type="button" onClick={() => setUploading(true)} className="btn btn-primary">
            <Icon name="upload" className="size-4" />
            Upload record
          </button>
        }
      />

      <SampleDataNote />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {['bp', 'blood_sugar', 'hba1c', 'weight'].map((t) => (
          <VitalTile key={t} type={t} vital={latest[t]} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <SectionCard
            title="Current prescription"
            description={current ? `Approved by Dr. ${current.doctor_name} on ${formatDate(current.approved_at)}` : undefined}
            action={
              <Link to="/patient/prescriptions" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                All
              </Link>
            }
          >
            <div className="p-4 sm:p-5">
              {current ? (
                <>
                  <MedicineTable medicines={current.final.medicines} />
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">{current.final.care_plan}</p>
                </>
              ) : (
                <p className="text-sm text-slate-500">No prescription yet. Your doctor will add one after reviewing your records.</p>
              )}
            </div>
          </SectionCard>

          <SectionCard
            title="Recent uploads"
            action={
              <Link to="/patient/records" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                All records
              </Link>
            }
          >
            <ul className="divide-y divide-slate-100">
              {docs.slice(0, 3).map((d) => (
                <DocumentItem key={d.id} doc={d} />
              ))}
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-6">
          <DoctorCard doctor={assignedDoctor} />
          <SectionCard title="Quick actions">
            <div className="grid gap-2 p-4">
              {[
                { to: '/patient/vitals', icon: 'activity', label: 'Add a BP or sugar reading' },
                { to: '/patient/timeline', icon: 'timeline', label: 'See my health timeline' },
                { to: '/patient/profile', icon: 'user', label: 'Update allergies & conditions' },
              ].map((a) => (
                <Link key={a.to} to={a.to} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50">
                  <Icon name={a.icon} className="size-5 text-brand-600" />
                  <span className="flex-1">{a.label}</span>
                  <Icon name="chevronRight" className="size-4 text-slate-400" />
                </Link>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>

      {uploading && (
        <UploadDocumentModal
          onClose={() => setUploading(false)}
          onUploaded={(doc) => {
            setDocs((d) => [doc, ...d])
            setUploading(false)
            toast('Uploaded. We are reading your record now.')
          }}
        />
      )}
    </div>
  )
}
