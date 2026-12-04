import { useCallback, useRef, useState } from 'react'
import { api } from '../../shared/api/client'
import type { GeofenceSnapshot } from '../../shared/api/types'
import { useRefreshLoop } from '../../shared/useRefreshLoop'

interface GeofenceFeed {
  snapshot: GeofenceSnapshot | null
  failed: boolean
}

export function useGeofenceFeed({ childId, onUnavailable, onSnapshot }: {
  childId: string
  onUnavailable: () => void
  onSnapshot: (snapshot: GeofenceSnapshot) => void
}) {
  const [feed, setFeed] = useState<GeofenceFeed>({ snapshot: null, failed: false })
  const writeCount = useRef(0)

  const read = useCallback(async (signal: AbortSignal) => {
    const writesBeforeRead = writeCount.current
    const snapshot = await api.geofence(childId, signal)
    if (signal.aborted || writesBeforeRead !== writeCount.current) return
    onSnapshot(snapshot)
    setFeed({ snapshot, failed: false })
  }, [childId, onSnapshot])
  const onFailure = useCallback(() => setFeed((previous) => ({ ...previous, failed: true })), [])
  useRefreshLoop({ enabled: true, read, onUnavailable, onFailure })

  const applyWrite = useCallback((snapshot: GeofenceSnapshot) => {
    writeCount.current++
    onSnapshot(snapshot)
    setFeed({ snapshot, failed: false })
  }, [onSnapshot])

  return { ...feed, applyWrite }
}
