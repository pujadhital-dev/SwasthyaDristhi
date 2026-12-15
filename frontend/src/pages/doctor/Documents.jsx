import { useState } from 'react'
import { PageHeader } from '../../components/ui'
import DocumentLibrary from '../../components/medical/DocumentLibrary'
import { DOC_CATEGORIES } from '../../config/records'
import useApi from '../../hooks/useApi'
import useProcessingPoll from '../../hooks/useProcessingPoll'
import { listDoctorDocuments, listMyPatients } from '../../services/recordsService'

const selectClass = 'input input-ok py-2 text-sm md:w-48'

export default function DoctorDocuments() {
  const [patientId, setPatientId] = useState('')
  const [category, setCategory] = useState('')

  // Patient and type filter on the server; search and status filter in DocumentLibrary.
  const { data: patients } = useApi(listMyPatients, [])
  const { data, loading, error, reload, refresh } = useApi(
    () => listDoctorDocuments({ patient: patientId, category }),
    [patientId, category],
  )
  useProcessingPoll(data, refresh)

  return (
    <div className="space-y-6">
      <PageHeader title="Documents" description="Reports, scans and notes uploaded by your patients" />

      <DocumentLibrary
        docs={data || []}
        loading={loading && !data}
        error={error}
        onRetry={reload}
        onChanged={refresh}
        showPatient
        hasServerFilters={Boolean(patientId || category)}
        emptyDescription="Uploads from your patients appear here."
        filters={
          <>
            <select value={patientId} onChange={(e) => setPatientId(e.target.value)} aria-label="Filter by patient" className={selectClass}>
              <option value="">All patients</option>
              {(patients || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
            <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by type" className={selectClass}>
              <option value="">All types</option>
              {Object.entries(DOC_CATEGORIES).map(([id, c]) => (
                <option key={id} value={id}>
                  {c.label}
                </option>
              ))}
            </select>
          </>
        }
      />
    </div>
  )
}
