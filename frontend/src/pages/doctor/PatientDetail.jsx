import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { Card, EmptyState, ErrorState, TableSkeleton } from '../../components/ui'
import Tabs from '../../components/ui/Tabs'
import PatientHeader from '../../components/doctor/PatientHeader'
import VerifyVitalsList from '../../components/doctor/VerifyVitalsList'
import VitalsCharts from '../../components/medical/VitalsCharts'
import { DocumentItem, SectionCard, Timeline, VitalTile } from '../../components/medical'
import { VITAL_TYPES } from '../../config/records'
import useApi from '../../hooks/useApi'
import useProcessingPoll from '../../hooks/useProcessingPoll'
import { getPatient, listPatientDocuments, listPatientVitals } from '../../services/recordsService'
import { buildTimeline, latestByType, unverified } from '../../utils/records'

function BackLink() {
  return (
    <Link to="/doctor/patients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-900">
      <Icon name="chevronLeft" className="size-4" />
      My patients
    </Link>
  )
}

export default function PatientDetail() {
  const { id } = useParams()
  const [tab, setTab] = useState('summary')
  const { data, loading, error, reload, refresh, setData } = useApi(async () => {
    const [patient, documents, vitals] = await Promise.all([getPatient(id), listPatientDocuments(id), listPatientVitals(id)])
    return { patient, documents, vitals }
  }, [id])
  useProcessingPoll(data?.documents, refresh)

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <BackLink />
        <Card>
          <TableSkeleton rows={4} cols={3} />
        </Card>
      </div>
    )
  }

  if (error) {
    const notFound = error === 'Not found.' || /not assigned/i.test(error)
    return (
      <div className="space-y-6">
        <BackLink />
        <Card>
          {notFound ? (
            <EmptyState icon="users" title="Patient not found" description="This patient is not assigned to you." />
          ) : (
            <ErrorState message={error} onRetry={reload} />
          )}
        </Card>
      </div>
    )
  }

  const { patient, documents: docs, vitals } = data
  const latest = latestByType(vitals)
  const toVerify = unverified(vitals).length
  const markVerified = (saved) =>
    setData((d) => ({ ...d, vitals: d.vitals.map((v) => (v.id === saved.id ? saved : v)) }))

  const tabs = [
    { id: 'summary', label: 'Summary', icon: 'grid' },
    { id: 'timeline', label: 'Timeline', icon: 'timeline' },
    { id: 'documents', label: 'Documents', icon: 'fileText', count: docs.length },
    { id: 'vitals', label: 'Vitals', icon: 'activity' },
    { id: 'prescriptions', label: 'Prescriptions', icon: 'pill' },
  ]

  return (
    <div className="space-y-6">
      <BackLink />
      <PatientHeader patient={patient} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Patient record" />

      {tab === 'summary' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
            {Object.keys(VITAL_TYPES).map((type) => (
              <VitalTile key={type} type={type} vital={latest[type]} />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard
              title="Values to verify"
              description={toVerify ? `${toVerify} read from reports by AI; confirm before they count` : 'Read from reports by AI'}
            >
              <VerifyVitalsList vitals={vitals} onVerified={markVerified} />
            </SectionCard>
            <SectionCard
              title="Latest documents"
              action={
                <button type="button" onClick={() => setTab('documents')} className="cursor-pointer text-sm font-semibold text-brand-600 hover:text-brand-700">
                  View all
                </button>
              }
            >
              <ul className="divide-y divide-slate-100">
                {docs.slice(0, 3).map((d) => (
                  <DocumentItem key={d.id} doc={d} />
                ))}
                {docs.length === 0 && <li className="px-5 py-6 text-sm text-slate-500">No documents yet.</li>}
              </ul>
            </SectionCard>
          </div>
        </div>
      )}

      {tab === 'timeline' && (
        <SectionCard title="Medical timeline" description="Built from the patient's documents and vitals">
          <Timeline events={buildTimeline({ documents: docs, vitals })} />
        </SectionCard>
      )}

      {tab === 'documents' && (
        <SectionCard title="Documents" description={`${docs.length} uploaded by the patient`}>
          <ul className="divide-y divide-slate-100">
            {docs.map((d) => (
              <DocumentItem key={d.id} doc={d} />
            ))}
            {docs.length === 0 && <li className="px-5 py-10 text-center text-slate-500">No documents yet.</li>}
          </ul>
        </SectionCard>
      )}

      {tab === 'vitals' && <VitalsCharts vitals={vitals} />}

      {tab === 'prescriptions' && (
        <Card>
          <EmptyState
            icon="pill"
            title="No prescriptions yet"
            description="AI prescription drafts for this patient will appear here for your review."
          />
        </Card>
      )}
    </div>
  )
}
