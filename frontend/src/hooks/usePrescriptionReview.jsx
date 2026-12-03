import { useState } from 'react'
import ReviewPrescriptionModal from '../components/doctor/ReviewPrescriptionModal'
import { useToast } from '../context/ToastContext'

/**
 * Keeps a list of prescriptions and the "review draft" modal for the doctor pages.
 * Static for now: approving/rejecting only updates local state.
 *   const { list, review, modal } = usePrescriptionReview(initial)
 */
export default function usePrescriptionReview(initial) {
  const toast = useToast()
  const [list, setList] = useState(initial)
  const [reviewing, setReviewing] = useState(null)

  const modal = reviewing && (
    <ReviewPrescriptionModal
      rx={reviewing}
      onClose={() => setReviewing(null)}
      onDecision={(saved) => {
        setList((rows) => rows.map((r) => (r.id === saved.id ? saved : r)))
        setReviewing(null)
        toast(saved.status === 'approved' ? 'Prescription approved and shared with the patient.' : 'Draft rejected.')
      }}
    />
  )

  return { list, review: setReviewing, modal }
}
