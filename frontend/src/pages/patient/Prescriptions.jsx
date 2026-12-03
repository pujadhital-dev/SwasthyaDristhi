import Icon from '../../components/common/Icon'
import { Card, EmptyState, PageHeader } from '../../components/ui'
import PrescriptionCard from '../../components/medical/PrescriptionCard'
import { SampleDataNote } from '../../components/medical'
import { ME, prescriptionsFor } from '../../data/mockData'

/** Patients only ever see prescriptions their doctor approved; AI drafts stay with the doctor. */
export default function PatientPrescriptions() {
  const approved = prescriptionsFor(ME).filter((r) => r.status === 'approved')
  const [current, ...past] = approved

  return (
    <div className="space-y-6">
      <PageHeader title="Prescriptions" description="Medicines and care plans approved by your doctor" />
      <SampleDataNote />

      <p className="flex items-start gap-2 rounded-xl bg-health-50 px-4 py-3 text-sm text-health-700">
        <Icon name="shield" className="mt-0.5 size-4 flex-none" />
        Every prescription here was checked and approved by your doctor. Do not change doses without asking them.
      </p>

      {!current ? (
        <Card>
          <EmptyState icon="pill" title="No prescriptions yet" description="Your doctor will add one after reviewing your records." />
        </Card>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-bold tracking-wide text-slate-500 uppercase">Current</h2>
            <PrescriptionCard rx={current} />
          </section>
          {past.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold tracking-wide text-slate-500 uppercase">Earlier</h2>
              {past.map((rx) => (
                <PrescriptionCard key={rx.id} rx={rx} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}
