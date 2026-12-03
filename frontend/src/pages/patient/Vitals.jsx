import { useState } from 'react'
import Icon from '../../components/common/Icon'
import { PageHeader } from '../../components/ui'
import AddVitalModal from '../../components/patient/AddVitalModal'
import VitalsCharts from '../../components/medical/VitalsCharts'
import { SampleDataNote, SectionCard, VitalTile } from '../../components/medical'
import { useToast } from '../../context/ToastContext'
import { latestVitals, ME, VITAL_TYPES, vitalsFor } from '../../data/mockData'
import { formatDate } from '../../utils/format'

export default function PatientVitals() {
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState([])

  const latest = { ...latestVitals(ME) }
  for (const v of added) latest[v.type] = v
  const recent = [...added, ...[...vitalsFor(ME)].reverse()].slice(0, 8)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vitals"
        description="Readings from your reports and the ones you add yourself"
        actions={
          <button type="button" onClick={() => setAdding(true)} className="btn btn-primary">
            <Icon name="plus" className="size-4" />
            Add reading
          </button>
        }
      />
      <SampleDataNote />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {Object.keys(VITAL_TYPES).map((t) => (
          <VitalTile key={t} type={t} vital={latest[t]} />
        ))}
      </div>

      <VitalsCharts patientId={ME} />

      <SectionCard title="Recent readings">
        <ul className="divide-y divide-slate-100">
          {recent.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{VITAL_TYPES[v.type].label}</p>
                <p className="text-sm text-slate-500">
                  {formatDate(v.measured_at)} · {v.source === 'manual' ? 'Added by you' : 'Read from a report'}
                  {!v.verified && ' · awaiting doctor check'}
                </p>
              </div>
              <p className="text-lg font-bold whitespace-nowrap text-slate-900 tabular-nums">
                {v.type === 'bp' ? `${v.value}/${v.value_2}` : v.value} <span className="text-sm font-medium text-slate-500">{v.unit}</span>
              </p>
            </li>
          ))}
        </ul>
      </SectionCard>

      {adding && (
        <AddVitalModal
          onClose={() => setAdding(false)}
          onSaved={(v) => {
            setAdded((a) => [v, ...a])
            setAdding(false)
            toast(`${VITAL_TYPES[v.type].label} saved.`)
          }}
        />
      )}
    </div>
  )
}
