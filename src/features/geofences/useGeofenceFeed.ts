import { useCallback, useRef, useState } from 'react'
import { api } from '../../shared/api/client'
import type { GeofenceSnapshot } from '../../shared/api/types'
import { useRefreshLoop } from '../../shared/useRefreshLoop'

interface GeofenceFeed {
  snapshot: GeofenceSnapshot | null
  failed: boolean
}

export function useGeofenceFeed({ childId, pairedAt, onUnavailable }: {
  childId: string
  pairedAt: string | null
  onUnavailable: () => void
}) {
  const [feed, setFeed] = useState<GeofenceFeed>({ snapshot: null, failed: false })
  const writeCount = useRef(0)

  const read = useCallback(async (signal: AbortSignal) => {
    const writesBeforeRead = writeCount.current
    const snapshot = await api.geofence(childId, signal)
    if (signal.aborted || writesBeforeRead !== writeCount.current) return
    setFeed({ snapshot, failed: false })
  }, [childId])
  const onFailure = useCallback(() => setFeed((previous) => ({ ...previous, failed: true })), [])
  useRefreshLoop({ enabled: true, read, onUnavailable, onFailure, restartKey: pairedAt })

  const applyWrite = useCallback((snapshot: GeofenceSnapshot) => {
    writeCount.current++
    setFeed({ snapshot, failed: false })
  }, [])

  return { ...feed, applyWrite }
}
