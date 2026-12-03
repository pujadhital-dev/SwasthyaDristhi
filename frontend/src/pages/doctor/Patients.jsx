import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { Avatar, Card, EmptyState, PageHeader } from '../../components/ui'
import { RiskBadge, SampleDataNote } from '../../components/medical'
import { patients, prescriptions } from '../../data/mockData'
import { ageFrom, genderLabel, relativeDays } from '../../utils/format'

export default function DoctorPatients() {
  const [search, setSearch] = useState('')
  const [risk, setRisk] = useState('')

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return patients.filter(
      (p) =>
        (!risk || p.risk === risk) &&
        (!q || `${p.full_name} ${p.patient_code} ${p.chronic_conditions.join(' ')}`.toLowerCase().includes(q)),
    )
  }, [search, risk])

  const draftsFor = (id) => prescriptions.filter((r) => r.patient_id === id && r.status === 'draft').length

  return (
    <div className="space-y-6">
      <PageHeader title="My patients" description={`${patients.length} patients assigned to you`} />
      <SampleDataNote />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Icon name="search" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, patient ID or condition"
              aria-label="Search patients"
              className="input input-ok pl-9"
            />
          </div>
          <select value={risk} onChange={(e) => setRisk(e.target.value)} aria-label="Filter by risk" className="input input-ok sm:w-44">
            <option value="">Any risk</option>
            <option value="high">High risk</option>
            <option value="medium">Watch</option>
            <option value="low">Stable</option>
          </select>
        </div>

        {rows.length === 0 ? (
          <EmptyState title="No patients match" description="Try a different search or risk filter." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((p) => {
              const drafts = draftsFor(p.id)
              return (
                <li key={p.id}>
                  <Link to={`/doctor/patients/${p.id}`} className="flex flex-col gap-3 px-5 py-4 hover:bg-slate-50 md:flex-row md:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={p.full_name} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{p.full_name}</p>
                        <p className="truncate text-sm text-slate-500">
                          {p.patient_code} · {ageFrom(p.dob)} yrs · {genderLabel(p.gender)} · {p.blood_group}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 md:w-56">{p.chronic_conditions.join(', ') || 'No chronic conditions'}</p>
                    <p className="text-sm text-slate-500 md:w-32">Upload {relativeDays(p.last_upload).toLowerCase()}</p>
                    <div className="flex items-center gap-2 md:w-48 md:justify-end">
                      {drafts > 0 && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          {drafts} draft
                        </span>
                      )}
                      <RiskBadge level={p.risk} />
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
