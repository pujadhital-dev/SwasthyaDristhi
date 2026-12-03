import { useMemo, useState } from 'react'
import { Card, EmptyState, PageHeader } from '../../components/ui'
import { DocumentItem, SampleDataNote } from '../../components/medical'
import { DOC_CATEGORIES, documents, getPatient, patients } from '../../data/mockData'
import { relativeDays } from '../../utils/format'

export default function DoctorDocuments() {
  const [patientId, setPatientId] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')

  const rows = useMemo(
    () =>
      documents
        .filter(
          (d) =>
            (!patientId || d.patient_id === patientId) &&
            (!category || d.doc_category === category) &&
            (!status || d.processing_status === status),
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [patientId, category, status],
  )

  return (
    <div className="space-y-6">
      <PageHeader title="Documents" description="Reports, scans and notes uploaded by your patients" />
      <SampleDataNote />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3">
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)} aria-label="Filter by patient" className="input input-ok">
            <option value="">All patients</option>
            {patients.map((p) => (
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
            <option value="uploaded">Queued</option>
            <option value="processing">Reading</option>
            <option value="done">Processed</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        {rows.length === 0 ? (
          <EmptyState title="No documents match" description="Try different filters." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((d) => (
              <DocumentItem
                key={d.id}
                doc={d}
                patientName={`${getPatient(d.patient_id).full_name} · ${relativeDays(d.created_at)}`}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
