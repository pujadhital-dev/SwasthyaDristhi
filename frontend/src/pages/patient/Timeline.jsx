import { useState } from 'react'
import { PageHeader } from '../../components/ui'
import Tabs from '../../components/ui/Tabs'
import { SampleDataNote, SectionCard, Timeline } from '../../components/medical'
import { ME, timelineFor } from '../../data/mockData'

const FILTERS = [
  { id: 'all', label: 'Everything' },
  { id: 'document', label: 'Records' },
  { id: 'vital', label: 'Vitals' },
  { id: 'prescription', label: 'Prescriptions' },
]

export default function PatientTimeline() {
  const [kind, setKind] = useState('all')
  const events = timelineFor(ME)
  const rows = kind === 'all' ? events : events.filter((e) => e.kind === kind)

  return (
    <div className="space-y-6">
      <PageHeader title="Health timeline" description="Your reports, readings and prescriptions in date order" />
      <SampleDataNote />
      <Tabs tabs={FILTERS} value={kind} onChange={setKind} label="Show" />
      <SectionCard title={`${rows.length} events`} description="Dates are the dates written on your reports">
        <Timeline events={rows} />
      </SectionCard>
    </div>
  )
}
