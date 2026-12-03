import { useEffect, useId, useState } from 'react'
import { Card } from '../../components/ui/Card'
import { api, ApiError } from '../../shared/api/client'
import type { ChildLocationReport } from '../../shared/api/types'
import { CoordinateMap } from './CoordinateMap'
import { fitPosition, type CoordinateViewport } from './coordinateProjection'
import { formatTimestamp } from './formatTimestamp'

const refreshInterval = 2000

interface LocationView {
  report: ChildLocationReport | null
  viewport: CoordinateViewport | null
  failed: boolean
  deadline: number | null
}

export function ChildLocation({ childId, enabled, onUnavailable }: {
  childId: string
  enabled: boolean
  onUnavailable: () => void
}) {
  const heading = useId()
  const [view, setView] = useState<LocationView>({ report: null, viewport: null, failed: false, deadline: null })
  const [expiredTimestamp, setExpiredTimestamp] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let reading = false

    const refresh = async () => {
      if (reading || controller.signal.aborted) return
      reading = true
      try {
        const { report, freshForMs } = await api.location(childId, controller.signal)
        if (controller.signal.aborted) return
        const deadline = freshForMs === null ? null : performance.now() + freshForMs
        setView((previous) => {
          const samePosition = previous.report?.location?.updatedAt === report.location?.updatedAt
          return {
            report, failed: false,
            deadline: samePosition && deadline !== null && previous.deadline !== null
              ? Math.min(deadline, previous.deadline) : deadline,
            viewport: report.location ? fitPosition(previous.viewport, report.location) : null,
          }
        })
      } catch (failure) {
        if (controller.signal.aborted) return
        if (failure instanceof ApiError && (failure.status === 401 || failure.status === 404)) {
          controller.abort()
          if (failure.status === 404) onUnavailable()
          return
        }
        setView((previous) => ({ ...previous, failed: true }))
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
  }, [childId, enabled, onUnavailable])

  const location = enabled ? view.report?.location ?? null : null
  const freshTimestamp = enabled && view.report?.locationStatus === 'FRESH' ? view.report.location.updatedAt : null
  const deadline = view.deadline
  const fresh = Boolean(freshTimestamp && freshTimestamp !== expiredTimestamp && !view.failed)

  useEffect(() => {
    if (!freshTimestamp || deadline === null) return
    const expire = () => setExpiredTimestamp(freshTimestamp)
    const timer = window.setTimeout(expire, Math.max(0, deadline - performance.now()))
    const recheck = () => {
      if (!document.hidden && performance.now() >= deadline) expire()
    }
    document.addEventListener('visibilitychange', recheck)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [deadline, freshTimestamp])

  return <Card>
    <section aria-labelledby={heading}>
      <h2 id={heading}>Location map</h2>
      <CoordinateMap location={location} viewport={enabled ? view.viewport : null} fresh={fresh} />
      {enabled && view.failed && <p role="alert">Location could not be refreshed. Retrying…</p>}
      {location ? <div>
        <h3>{fresh ? 'Current location' : 'Last known location'}</h3>
        <p>{location.lat}, {location.lon}</p>
        <p>Updated <time dateTime={location.updatedAt}>{formatTimestamp(location.updatedAt)}</time></p>
      </div> : <>
        {!enabled && <p>Pair a device to receive GPS updates.</p>}
        {enabled && !view.report && !view.failed && <p role="status">Loading location…</p>}
        {enabled && view.report?.locationStatus === 'UNAVAILABLE' && <p>No location has been received.</p>}
      </>}
    </section>
  </Card>
}
