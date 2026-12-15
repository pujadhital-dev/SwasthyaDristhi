import { useState } from 'react'
import Icon from '../../components/common/Icon'
import { PageHeader } from '../../components/ui'
import UploadDocumentModal from '../../components/patient/UploadDocumentModal'
import DocumentLibrary from '../../components/medical/DocumentLibrary'
import { DOC_CATEGORIES } from '../../config/records'
import { useToast } from '../../context/ToastContext'
import useApi from '../../hooks/useApi'
import useProcessingPoll from '../../hooks/useProcessingPoll'
import { listMyDocuments } from '../../services/recordsService'

export default function PatientRecords() {
  const toast = useToast()
  const { data, loading, error, reload, refresh, setData } = useApi(listMyDocuments, [])
  useProcessingPoll(data, refresh)
  const [category, setCategory] = useState('')
  const [uploading, setUploading] = useState(false)

  const docs = data || []
  const rows = category ? docs.filter((d) => d.doc_category === category) : docs

  return (
    <div className="space-y-6">
      <PageHeader
        title="My records"
        description="Everything you have uploaded, newest report first"
        actions={
          <button type="button" onClick={() => setUploading(true)} className="btn btn-primary">
            <Icon name="upload" className="size-4" />
            Upload record
          </button>
        }
      />

      <DocumentLibrary
        docs={rows}
        loading={loading && !data}
        error={error}
        onRetry={reload}
        onChanged={refresh}
        onDeleted={(doc) => setData((d) => (d || []).filter((x) => x.id !== doc.id))}
        hasServerFilters={Boolean(category)}
        emptyText="No records yet"
        emptyDescription="Upload a lab report, prescription or X-ray to start your timeline."
        emptyAction={
          <button type="button" onClick={() => setUploading(true)} className="btn btn-primary">
            Upload your first record
          </button>
        }
        filters={
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by type"
            className="input input-ok py-2 text-sm md:w-48"
          >
            <option value="">All types ({docs.length})</option>
            {Object.entries(DOC_CATEGORIES).map(([id, c]) => {
              const n = docs.filter((d) => d.doc_category === id).length
              return (
                n > 0 && (
                  <option key={id} value={id}>
                    {c.label} ({n})
                  </option>
                )
              )
            })}
          </select>
        }
      />

      {uploading && (
        <UploadDocumentModal
          onClose={() => setUploading(false)}
          onUploaded={(doc) => {
            // Keep the list ordered by report date, newest first, like the API.
            setData((d) => [doc, ...(d || [])].sort((a, b) => b.document_date.localeCompare(a.document_date)))
            setUploading(false)
            toast('Record uploaded.')
          }}
        />
      )}
    </div>
  )
}
