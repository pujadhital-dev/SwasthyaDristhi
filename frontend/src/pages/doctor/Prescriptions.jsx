import { useState } from 'react'
import { Card, EmptyState, PageHeader } from '../../components/ui'
import Tabs from '../../components/ui/Tabs'
import PrescriptionCard from '../../components/medical/PrescriptionCard'
import { SampleDataNote } from '../../components/medical'
import usePrescriptionReview from '../../hooks/usePrescriptionReview'
import { getPatient, prescriptions } from '../../data/mockData'

const FILTERS = [
  { id: 'draft', label: 'To review' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
]

export default function DoctorPrescriptions() {
  const [status, setStatus] = useState('draft')
  const { list, review, modal } = usePrescriptionReview(prescriptions)
  const rows = list.filter((r) => r.status === status)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prescriptions"
        description="Review AI drafts. Only what you approve is shared with the patient."
      />
      <SampleDataNote />
      <Tabs
        label="Prescription status"
        value={status}
        onChange={setStatus}
        tabs={FILTERS.map((f) => ({ ...f, count: list.filter((r) => r.status === f.id).length }))}
      />

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon="pill"
            title={status === 'draft' ? 'You are all caught up' : 'Nothing here yet'}
            description={status === 'draft' ? 'New AI drafts appear here when patients upload reports.' : undefined}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {rows.map((rx) => {
            const p = getPatient(rx.patient_id)
            return (
              <PrescriptionCard key={rx.id} rx={rx} onReview={review} patientName={`${p.full_name} · ${p.patient_code}`} />
            )
          })}
        </div>
      )}

      {modal}
    </div>
  )
}
