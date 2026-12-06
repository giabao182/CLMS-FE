import { useCallback, useRef, useState } from 'react'
import { api } from '../../shared/api/client'
import type { Expiring, GeofenceSnapshot } from '../../shared/api/types'
import { useExpired } from '../../shared/useExpired'
import { useRefreshLoop } from '../../shared/useRefreshLoop'

interface GeofenceFeed {
  pairedAt: string | null
  snapshot: Expiring<GeofenceSnapshot> | null
  failed: boolean
}

export function useGeofenceFeed({ childId, pairedAt, onUnavailable }: {
  childId: string
  pairedAt: string | null
  onUnavailable: () => void
}) {
  const [feed, setFeed] = useState<GeofenceFeed>({ pairedAt, snapshot: null, failed: false })
  const writeCount = useRef(0)

  const read = useCallback(async (signal: AbortSignal) => {
    const writesBeforeRead = writeCount.current
    const snapshot = await api.geofence(childId, signal)
    if (signal.aborted || writesBeforeRead !== writeCount.current) return
    setFeed({ pairedAt, snapshot, failed: false })
  }, [childId, pairedAt])
  const onFailure = useCallback(() => setFeed((previous) => ({ ...previous, failed: true })), [])
  useRefreshLoop({ enabled: true, read, onUnavailable, onFailure })

  const applyWrite = useCallback((snapshot: Expiring<GeofenceSnapshot>) => {
    writeCount.current++
    setFeed({ pairedAt, snapshot, failed: false })
  }, [pairedAt])

  const resultExpired = useExpired(feed.snapshot?.deadline ?? null)

  return {
    snapshot: feed.snapshot, failed: feed.failed, current: feed.pairedAt === pairedAt, resultFresh: !resultExpired, applyWrite,
  }
}
