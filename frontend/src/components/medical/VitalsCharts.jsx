import LineChart from '../charts/LineChart'
import { SectionCard } from '.'
import { vitalsOfType } from '../../utils/records'

const toPoints = (rows, key = 'value') => rows.map((v) => ({ x: v.measured_at, y: v[key] }))

/**
 * Trend charts for a patient's vitals (one measure per chart, never two scales on one axis).
 * vitals: the patient's readings from the API, oldest first.
 */
export default function VitalsCharts({ vitals = [] }) {
  const bp = vitalsOfType(vitals, 'bp')
  const a1c = vitalsOfType(vitals, 'hba1c')
  const sugar = vitalsOfType(vitals, 'blood_sugar')
  const weight = vitalsOfType(vitals, 'weight')

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <SectionCard title="Blood pressure" description="mmHg · dashed line marks 140, the high-BP limit">
        <div className="p-5">
          <LineChart
            label="Blood pressure"
            unit="mmHg"
            target={{ y: 140, label: '140' }}
            series={[
              { name: 'Systolic', values: toPoints(bp) },
              { name: 'Diastolic', values: toPoints(bp, 'value_2') },
            ]}
          />
        </div>
      </SectionCard>
      <SectionCard title="HbA1c" description="% · dashed line marks the 7% treatment target">
        <div className="p-5">
          <LineChart label="HbA1c" unit="%" target={{ y: 7, label: '7%' }} series={[{ name: 'HbA1c', values: toPoints(a1c) }]} />
        </div>
      </SectionCard>
      <SectionCard title="Fasting blood sugar" description="mg/dL · 126 or more suggests diabetes">
        <div className="p-5">
          <LineChart
            label="Fasting blood sugar"
            unit="mg/dL"
            target={{ y: 126, label: '126' }}
            series={[{ name: 'Fasting sugar', values: toPoints(sugar) }]}
          />
        </div>
      </SectionCard>
      <SectionCard title="Weight" description="kg">
        <div className="p-5">
          <LineChart label="Weight" unit="kg" series={[{ name: 'Weight', values: toPoints(weight) }]} />
        </div>
      </SectionCard>
    </div>
  )
}
