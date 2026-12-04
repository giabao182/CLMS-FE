import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../../shared/api/client'
import type { GeofenceSnapshot } from '../../shared/api/types'
import { refreshInterval } from '../children/useLocationFeed'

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
  const version = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    let reading = false

    const refresh = async () => {
      if (reading || controller.signal.aborted) return
      reading = true
      const started = version.current
      try {
        const snapshot = await api.geofence(childId, controller.signal)
        if (controller.signal.aborted || started !== version.current) return
        onSnapshot(snapshot)
        setFeed({ snapshot, failed: false })
      } catch (failure) {
        if (controller.signal.aborted) return
        if (failure instanceof ApiError && (failure.status === 401 || failure.status === 404)) {
          controller.abort()
          if (failure.status === 404) onUnavailable()
          return
        }
        if (started === version.current) setFeed((previous) => ({ ...previous, failed: true }))
      } finally {
        reading = false
      }
    }

    const timer = window.setInterval(() => void refresh(), refreshInterval)
    void refresh()
    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [childId, onSnapshot, onUnavailable])

  const apply = useCallback((snapshot: GeofenceSnapshot) => {
    version.current++
    onSnapshot(snapshot)
    setFeed({ snapshot, failed: false })
  }, [onSnapshot])

  return { ...feed, apply }
}
