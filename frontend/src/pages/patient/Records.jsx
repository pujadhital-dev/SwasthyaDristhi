import { useState } from 'react'
import Icon from '../../components/common/Icon'
import { Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from '../../components/ui'
import Tabs from '../../components/ui/Tabs'
import UploadDocumentModal from '../../components/patient/UploadDocumentModal'
import { DocumentItem } from '../../components/medical'
import { DOC_CATEGORIES } from '../../config/records'
import { useToast } from '../../context/ToastContext'
import useApi from '../../hooks/useApi'
import { listMyDocuments } from '../../services/recordsService'

export default function PatientRecords() {
  const toast = useToast()
  const { data, loading, error, reload, setData } = useApi(listMyDocuments, [])
  const [category, setCategory] = useState('all')
  const [uploading, setUploading] = useState(false)

  const docs = data || []
  const rows = category === 'all' ? docs : docs.filter((d) => d.doc_category === category)
  const tabs = [
    { id: 'all', label: 'All', count: docs.length },
    ...Object.entries(DOC_CATEGORIES)
      .map(([id, c]) => ({ id, label: c.label, count: docs.filter((d) => d.doc_category === id).length }))
      .filter((t) => t.count > 0),
  ]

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
      {docs.length > 0 && <Tabs tabs={tabs} value={category} onChange={setCategory} label="Record type" />}

      <Card>
        {loading && !data ? (
          <TableSkeleton rows={4} cols={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon="fileText"
            title="No records yet"
            description="Upload a lab report, prescription or X-ray to start your timeline."
            action={
              <button type="button" onClick={() => setUploading(true)} className="btn btn-primary">
                Upload your first record
              </button>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((d) => (
              <DocumentItem key={d.id} doc={d} />
            ))}
          </ul>
        )}
      </Card>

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
