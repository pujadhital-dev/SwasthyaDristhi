import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { ErrorState, PageHeader, TableSkeleton } from '../../components/ui'
import DoctorCard from '../../components/patient/DoctorCard'
import UploadDocumentModal from '../../components/patient/UploadDocumentModal'
import { DocumentItem, SectionCard, VitalTile } from '../../components/medical'
import { useToast } from '../../context/ToastContext'
import useApi from '../../hooks/useApi'
import useProcessingPoll from '../../hooks/useProcessingPoll'
import { firstName, getCurrentUser } from '../../services/authService'
import { getMyDoctor, listMyDocuments, listMyVitals } from '../../services/recordsService'
import { latestByType } from '../../utils/records'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function PatientOverview() {
  const user = getCurrentUser()
  const toast = useToast()
  const [uploading, setUploading] = useState(false)
  const { data, loading, error, reload, refresh, setData } = useApi(async () => {
    const [documents, vitals, doctor] = await Promise.all([listMyDocuments(), listMyVitals(), getMyDoctor()])
    return { documents, vitals, doctor }
  }, [])
  useProcessingPoll(data?.documents, refresh)

  const latest = latestByType(data?.vitals || [])
  const docs = data?.documents || []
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

      {error && (
        <SectionCard title="Your records">
          <ErrorState message={error} onRetry={reload} />
        </SectionCard>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {['bp', 'blood_sugar', 'hba1c', 'weight'].map((t) => (
          <VitalTile key={t} type={t} vital={latest[t]} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <SectionCard
            title="Current prescription"
            action={
              <Link to="/patient/prescriptions" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                All
              </Link>
            }
          >
            <p className="p-4 text-sm text-slate-500 sm:p-5">
              No prescription yet. Your doctor will add one after reviewing your records.
            </p>
          </SectionCard>

          <SectionCard
            title="Recent uploads"
            action={
              <Link to="/patient/records" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                All records
              </Link>
            }
          >
            {loading && !data ? (
              <TableSkeleton rows={3} cols={3} />
            ) : (
              <ul className="divide-y divide-slate-100">
                {docs.slice(0, 3).map((d) => (
                  <DocumentItem key={d.id} doc={d} />
                ))}
                {docs.length === 0 && (
                  <li className="px-5 py-6 text-sm text-slate-500">
                    Nothing uploaded yet. Add a lab report, prescription or X-ray to start your timeline.
                  </li>
                )}
              </ul>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          {data && <DoctorCard doctor={data.doctor} />}
          <SectionCard title="Quick actions">
            <div className="grid gap-2 p-4">
              {[
                { to: '/patient/vitals', icon: 'activity', label: 'Add a BP or sugar reading' },
                { to: '/patient/timeline', icon: 'timeline', label: 'See my health timeline' },
                { to: '/patient/profile', icon: 'user', label: 'Update allergies & conditions' },
              ].map((a) => (
                <Link key={a.to} to={a.to} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50">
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
            setData((d) =>
              d && {
                ...d,
                documents: [doc, ...d.documents].sort((a, b) => b.document_date.localeCompare(a.document_date)),
              },
            )
            setUploading(false)
            toast('Record uploaded.')
          }}
        />
      )}
    </div>
  )
}
