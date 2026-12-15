import { useEffect } from 'react'

const POLL_MS = 4000
const IN_PROGRESS = ['uploaded', 'processing']

export const isInProgress = (doc) => IN_PROGRESS.includes(doc?.processing_status)

/**
 * While any of `docs` is still queued or being read (OCR runs in the background on the server),
 * call `refresh` every few seconds. Stops by itself once everything is processed or failed.
 */
export default function useProcessingPoll(docs, refresh) {
  const active = (docs || []).some(isInProgress)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(refresh, POLL_MS)
    return () => clearInterval(timer)
  }, [active, refresh])
}
