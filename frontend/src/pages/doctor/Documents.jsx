import { useState } from 'react'
import { Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from '../../components/ui'
import { DocumentItem } from '../../components/medical'
import { DOC_CATEGORIES, PROCESSING_STATUSES } from '../../config/records'
import useApi from '../../hooks/useApi'
import { listDoctorDocuments, listMyPatients } from '../../services/recordsService'
import { relativeDays } from '../../utils/format'

export default function DoctorDocuments() {
  const [patientId, setPatientId] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')

  // Filtering happens on the server; the patient list only fills the filter menu.
  const { data: patients } = useApi(listMyPatients, [])
  const { data, loading, error, reload } = useApi(
    () => listDoctorDocuments({ patient: patientId, category, status }),
    [patientId, category, status],
  )
  const rows = data || []

  return (
    <div className="space-y-6">
      <PageHeader title="Documents" description="Reports, scans and notes uploaded by your patients" />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3">
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)} aria-label="Filter by patient" className="input input-ok">
            <option value="">All patients</option>
            {(patients || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by type" className="input input-ok">
            <option value="">All types</option>
            {Object.entries(DOC_CATEGORIES).map(([id, c]) => (
              <option key={id} value={id}>
                {c.label}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className="input input-ok">
            <option value="">Any status</option>
            {Object.entries(PROCESSING_STATUSES).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {loading && !data ? (
          <TableSkeleton rows={4} cols={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon="fileText"
            title={patientId || category || status ? 'No documents match' : 'No documents yet'}
            description={patientId || category || status ? 'Try different filters.' : 'Uploads from your patients appear here.'}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((d) => (
              <DocumentItem key={d.id} doc={d} patientName={`${d.patient_name} · ${relativeDays(d.created_at)}`} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
