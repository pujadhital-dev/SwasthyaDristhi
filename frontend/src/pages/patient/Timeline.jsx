import { useState } from 'react'
import { ErrorState, PageHeader, TableSkeleton } from '../../components/ui'
import Tabs from '../../components/ui/Tabs'
import { SectionCard, Timeline } from '../../components/medical'
import useApi from '../../hooks/useApi'
import { listMyDocuments, listMyVitals } from '../../services/recordsService'
import { buildTimeline } from '../../utils/records'

const FILTERS = [
  { id: 'all', label: 'Everything' },
  { id: 'document', label: 'Records' },
  { id: 'vital', label: 'Vitals' },
]

export default function PatientTimeline() {
  const [kind, setKind] = useState('all')
  const { data, loading, error, reload } = useApi(async () => {
    const [documents, vitals] = await Promise.all([listMyDocuments(), listMyVitals()])
    return { documents, vitals }
  }, [])

  // Approved prescriptions join the timeline once the prescriptions API exists.
  const events = data ? buildTimeline(data) : []
  const rows = kind === 'all' ? events : events.filter((e) => e.kind === kind)

  return (
    <div className="space-y-6">
      <PageHeader title="Health timeline" description="Your reports and readings in date order" />
      <Tabs tabs={FILTERS} value={kind} onChange={setKind} label="Show" />
      <SectionCard title={data ? `${rows.length} events` : 'Events'} description="Dates are the dates written on your reports">
        {loading && !data ? (
          <TableSkeleton rows={4} cols={2} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : (
          <Timeline events={rows} />
        )}
      </SectionCard>
    </div>
  )
}
