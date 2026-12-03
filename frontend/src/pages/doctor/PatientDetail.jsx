import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { Card, EmptyState } from '../../components/ui'
import Tabs from '../../components/ui/Tabs'
import PatientHeader from '../../components/doctor/PatientHeader'
import VerifyVitalsList from '../../components/doctor/VerifyVitalsList'
import PrescriptionCard from '../../components/medical/PrescriptionCard'
import VitalsCharts from '../../components/medical/VitalsCharts'
import { DocumentItem, SampleDataNote, SectionCard, Timeline, VitalTile } from '../../components/medical'
import usePrescriptionReview from '../../hooks/usePrescriptionReview'
import { documentsFor, getPatient, latestVitals, prescriptionsFor, timelineFor, VITAL_TYPES } from '../../data/mockData'

function RiskFlags({ flags }) {
  if (!flags.length) return null
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
      <p className="flex items-center gap-2 font-semibold text-rose-900">
        <Icon name="alert" className="size-5" />
        Risk flags
      </p>
      <ul className="mt-2 space-y-1 text-base text-rose-800">
        {flags.map((f) => (
          <li key={f}>• {f}</li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-rose-700">Calculated from reports and vitals. Please confirm clinically.</p>
    </div>
  )
}

export default function PatientDetail() {
  const { id } = useParams()
  const patient = getPatient(id)
  const [tab, setTab] = useState('summary')
  const { list: rxList, review, modal } = usePrescriptionReview(prescriptionsFor(id))

  if (!patient) {
    return (
      <Card>
        <EmptyState
          icon="users"
          title="Patient not found"
          description="This patient is not assigned to you."
          action={
            <Link to="/doctor/patients" className="btn btn-secondary">
              Back to my patients
            </Link>
          }
        />
      </Card>
    )
  }

  const docs = documentsFor(id)
  const latest = latestVitals(id)
  const tabs = [
    { id: 'summary', label: 'Summary', icon: 'grid' },
    { id: 'timeline', label: 'Timeline', icon: 'timeline' },
    { id: 'documents', label: 'Documents', icon: 'fileText', count: docs.length },
    { id: 'vitals', label: 'Vitals', icon: 'activity' },
    { id: 'prescriptions', label: 'Prescriptions', icon: 'pill', count: rxList.length },
  ]

  return (
    <div className="space-y-6">
      <Link to="/doctor/patients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-900">
        <Icon name="chevronLeft" className="size-4" />
        My patients
      </Link>

      <PatientHeader patient={patient} />
      <SampleDataNote />
      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Patient record" />

      {tab === 'summary' && (
        <div className="space-y-6">
          <RiskFlags flags={patient.flags} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
            {Object.keys(VITAL_TYPES).map((type) => (
              <VitalTile key={type} type={type} vital={latest[type]} />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard title="Values to verify" description="Read from reports by AI; confirm before they count">
              <VerifyVitalsList patientId={id} />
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
        <SectionCard title="Medical timeline" description="Built from documents, vitals and approved prescriptions">
          <Timeline events={timelineFor(id)} />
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

      {tab === 'vitals' && <VitalsCharts patientId={id} />}

      {tab === 'prescriptions' && (
        <div className="space-y-4">
          {rxList.length === 0 ? (
            <Card>
              <EmptyState icon="pill" title="No prescriptions yet" />
            </Card>
          ) : (
            rxList.map((rx) => <PrescriptionCard key={rx.id} rx={rx} onReview={review} />)
          )}
        </div>
      )}

      {modal}
    </div>
  )
}
