// Pure helpers that turn API rows (documents, vitals) into what the dashboards show.
import { DOC_CATEGORIES } from '../config/records'

/** Vitals of one type, oldest first (the API already sends them in this order). */
export const vitalsOfType = (vitals, type) => vitals.filter((v) => v.type === type)

/** {type: newest reading} from a list sorted oldest first. */
export function latestByType(vitals) {
  const out = {}
  for (const v of vitals) out[v.type] = v
  return out
}

/** Newest readings first, for "recent readings" lists. */
export const newestFirst = (vitals) =>
  [...vitals].sort((a, b) => b.measured_at.localeCompare(a.measured_at) || b.created_at.localeCompare(a.created_at))

/** Readings the AI read from a report that the doctor has not confirmed yet. */
export const unverified = (vitals) => vitals.filter((v) => !v.verified)

export const formatVitalValue = (v) => (v.type === 'bp' ? `${v.value}/${v.value_2}` : `${v.value}`)

const BP_EVENTS = 3 // only the last few BP readings, so the timeline stays readable

/** Timeline events (newest first) from documents, vitals and approved prescriptions. */
export function buildTimeline({ documents = [], vitals = [], prescriptions = [] }) {
  const events = []
  for (const d of documents) {
    const cat = DOC_CATEGORIES[d.doc_category] || DOC_CATEGORIES.other
    events.push({
      id: `t-${d.id}`,
      date: d.document_date,
      kind: 'document',
      icon: cat.icon,
      title: `${cat.label} uploaded`,
      detail: d.file_name,
    })
  }
  for (const r of prescriptions.filter((x) => x.status === 'approved')) {
    events.push({
      id: `t-${r.id}`,
      date: r.approved_at.slice(0, 10),
      kind: 'prescription',
      icon: 'pill',
      title: 'Prescription approved',
      detail: r.final.medicines.map((m) => `${m.name} ${m.dose}`).join(', '),
    })
  }
  for (const v of vitalsOfType(vitals, 'bp').slice(-BP_EVENTS)) {
    events.push({
      id: `t-${v.id}`,
      date: v.measured_at,
      kind: 'vital',
      icon: 'heart',
      title: 'Blood pressure recorded',
      detail: `${v.value}/${v.value_2} mmHg${v.source === 'extracted' ? ' · read from a report' : ''}`,
      warn: v.value >= 140 || v.value_2 >= 90,
    })
  }
  return events.sort((a, b) => b.date.localeCompare(a.date))
}
