import { useState } from 'react'
import Icon from '../../components/common/Icon'
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from '../../components/ui'
import AddVitalModal from '../../components/patient/AddVitalModal'
import VitalsCharts from '../../components/medical/VitalsCharts'
import { SectionCard, VitalTile } from '../../components/medical'
import { VITAL_TYPES } from '../../config/records'
import { useToast } from '../../context/ToastContext'
import useApi from '../../hooks/useApi'
import { listMyVitals } from '../../services/recordsService'
import { formatDate } from '../../utils/format'
import { formatVitalValue, latestByType, newestFirst } from '../../utils/records'

/** Inserts a reading into a list kept oldest first (the API order). */
const insertByDate = (list, v) =>
  [...list, v].sort((a, b) => a.measured_at.localeCompare(b.measured_at) || a.created_at.localeCompare(b.created_at))

export default function PatientVitals() {
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const { data, loading, error, reload, setData } = useApi(() => listMyVitals(), [])

  const vitals = data || []
  const latest = latestByType(vitals)
  const recent = newestFirst(vitals).slice(0, 8)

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

      {error ? (
        <SectionCard title="Vitals">
          <ErrorState message={error} onRetry={reload} />
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
            {Object.keys(VITAL_TYPES).map((t) => (
              <VitalTile key={t} type={t} vital={latest[t]} />
            ))}
          </div>

          <VitalsCharts vitals={vitals} />

          <SectionCard title="Recent readings">
            {loading && !data ? (
              <TableSkeleton rows={3} cols={3} />
            ) : recent.length === 0 ? (
              <EmptyState
                icon="activity"
                title="No readings yet"
                description="Add a blood pressure or sugar reading to start tracking your trends."
              />
            ) : (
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
                      {formatVitalValue(v)} <span className="text-sm font-medium text-slate-500">{v.unit}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}

      {adding && (
        <AddVitalModal
          onClose={() => setAdding(false)}
          onSaved={(v) => {
            setData((list) => insertByDate(list || [], v))
            setAdding(false)
            toast(`${VITAL_TYPES[v.type].label} saved.`)
          }}
        />
      )}
    </div>
  )
}
