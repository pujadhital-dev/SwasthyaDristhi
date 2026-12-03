import { useState } from 'react'
import Icon from '../../components/common/Icon'
import { Card, EmptyState, PageHeader } from '../../components/ui'
import Tabs from '../../components/ui/Tabs'
import UploadDocumentModal from '../../components/patient/UploadDocumentModal'
import { DocumentItem, SampleDataNote } from '../../components/medical'
import { useToast } from '../../context/ToastContext'
import { DOC_CATEGORIES, documentsFor, ME } from '../../data/mockData'

export default function PatientRecords() {
  const toast = useToast()
  const [docs, setDocs] = useState(() => documentsFor(ME))
  const [category, setCategory] = useState('all')
  const [uploading, setUploading] = useState(false)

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
      <SampleDataNote />
      <Tabs tabs={tabs} value={category} onChange={setCategory} label="Record type" />

      <Card>
        {rows.length === 0 ? (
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
            setDocs((d) => [doc, ...d])
            setUploading(false)
            toast('Uploaded. We are reading your record now.')
          }}
        />
      )}
    </div>
  )
}
