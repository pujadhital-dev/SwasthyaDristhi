import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Loads data from the API when the component mounts (and when `deps` change).
 *
 *   const { data, loading, error, reload, setData } = useApi(() => listMyDocuments(), [])
 *
 * - data:    the response (null until it arrives)
 * - error:   a message to show, or ''
 * - reload:  fetch again (e.g. a "Try again" button)
 * - refresh: fetch again quietly: no loading state, and a failed request keeps the old data
 *            (for background polling)
 * - setData: change the list locally after an upload or edit, without refetching
 */
export default function useApi(load, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const requestId = useRef(0)
  const loadRef = useRef(load)

  // Always call the newest `load` (it may close over new props), without refetching on every render.
  useEffect(() => {
    loadRef.current = load
  })

  const reload = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const result = await loadRef.current()
      if (id === requestId.current) setData(result) // ignore answers to older requests
    } catch (err) {
      if (id === requestId.current) setError(err.message)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [])

  const refresh = useCallback(async () => {
    const id = ++requestId.current
    try {
      const result = await loadRef.current()
      if (id === requestId.current) {
        setData(result)
        setError('')
      }
    } catch {
      // Keep showing the last good data; the next poll tries again.
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps

  return { data, loading, error, reload, refresh, setData }
}
