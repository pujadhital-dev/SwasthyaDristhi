import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/common/Icon'
import { Avatar, Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from '../../components/ui'
import useApi from '../../hooks/useApi'
import { listMyPatients } from '../../services/recordsService'
import { genderLabel, relativeDays } from '../../utils/format'

export default function DoctorPatients() {
  const { data, loading, error, reload } = useApi(listMyPatients, [])
  const [search, setSearch] = useState('')
  const [onlyToVerify, setOnlyToVerify] = useState(false)
  const patients = useMemo(() => data || [], [data])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return patients.filter(
      (p) =>
        (!onlyToVerify || p.unverified_count > 0) &&
        (!q || `${p.full_name} ${p.patient_code} ${p.chronic_conditions.join(' ')}`.toLowerCase().includes(q)),
    )
  }, [patients, search, onlyToVerify])

  return (
    <div className="space-y-6">
      <PageHeader
        title="My patients"
        description={data ? `${patients.length} patients assigned to you` : 'Patients assigned to you'}
      />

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
          <select
            value={onlyToVerify ? 'verify' : ''}
            onChange={(e) => setOnlyToVerify(e.target.value === 'verify')}
            aria-label="Filter patients"
            className="input input-ok sm:w-52"
          >
            <option value="">All patients</option>
            <option value="verify">Values to verify</option>
          </select>
        </div>

        {loading && !data ? (
          <TableSkeleton rows={4} cols={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : patients.length === 0 ? (
          <EmptyState icon="users" title="No patients yet" description="Patients appear here once the admin assigns them to you." />
        ) : rows.length === 0 ? (
          <EmptyState title="No patients match" description="Try a different search or filter." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((p) => (
              <li key={p.id}>
                <Link to={`/doctor/patients/${p.id}`} className="flex flex-col gap-3 px-5 py-4 hover:bg-slate-50 md:flex-row md:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={p.full_name} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{p.full_name}</p>
                      <p className="truncate text-sm text-slate-500">
                        {p.patient_code} · {p.age} yrs · {genderLabel(p.gender)}
                        {p.blood_group && ` · ${p.blood_group}`}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 md:w-56">{p.chronic_conditions.join(', ') || 'No chronic conditions'}</p>
                  <p className="text-sm text-slate-500 md:w-36">
                    {p.last_upload ? `Upload ${relativeDays(p.last_upload).toLowerCase()}` : 'No uploads yet'}
                  </p>
                  <div className="flex items-center gap-2 md:w-40 md:justify-end">
                    {p.unverified_count > 0 && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                        {p.unverified_count} to verify
                      </span>
                    )}
                    <span className="text-sm text-slate-500">{p.document_count} docs</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
