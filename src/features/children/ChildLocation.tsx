import { useEffect, useId, useState } from 'react'
import { Card } from '../../components/ui/Card'
import { api, ApiError } from '../../shared/api/client'
import type { ChildLocationReport } from '../../shared/api/types'
import { CoordinateMap } from './CoordinateMap'
import { fitPosition, type CoordinateViewport } from './coordinateProjection'
import { formatTimestamp } from './formatTimestamp'

const refreshInterval = 2000
const maxGpsAge = 5000

interface LocationView {
  report: ChildLocationReport | null
  viewport: CoordinateViewport | null
  failed: boolean
  receivedAt: number
}

export function ChildLocation({ childId, enabled, onUnavailable }: {
  childId: string
  enabled: boolean
  onUnavailable: () => void
}) {
  const heading = useId()
  const [view, setView] = useState<LocationView>({ report: null, viewport: null, failed: false, receivedAt: 0 })
  const [expiredTimestamp, setExpiredTimestamp] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let timer: number | undefined

    const refresh = async () => {
      try {
        const report = await api.location(childId, controller.signal)
        if (controller.signal.aborted) return
        const receivedAt = Date.now()
        setView((previous) => ({
          report, receivedAt, failed: false,
          viewport: report.location ? fitPosition(previous.viewport, report.location) : null,
        }))
      } catch (failure) {
        if (controller.signal.aborted) return
        if (failure instanceof ApiError) {
          if (failure.status === 401) return
          if (failure.status === 404) {
            onUnavailable()
            return
          }
        }
        setView((previous) => ({ ...previous, failed: true }))
      }
      if (!controller.signal.aborted) timer = window.setTimeout(() => void refresh(), refreshInterval)
    }

    void refresh()
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [childId, enabled, onUnavailable])

  const location = enabled ? view.report?.location ?? null : null
  const freshTimestamp = enabled && view.report?.locationStatus === 'FRESH' ? view.report.location.updatedAt : null
  const freshUntil = freshTimestamp ? Date.parse(freshTimestamp) + maxGpsAge : 0
  const fresh = Boolean(freshTimestamp && freshTimestamp !== expiredTimestamp && !view.failed && view.receivedAt <= freshUntil)

  useEffect(() => {
    if (!freshTimestamp || !Number.isFinite(freshUntil)) return
    const expire = () => setExpiredTimestamp(freshTimestamp)
    const timer = window.setTimeout(expire, Math.max(0, freshUntil + 1 - Date.now()))
    const recheck = () => {
      if (!document.hidden && Date.now() > freshUntil) expire()
    }
    document.addEventListener('visibilitychange', recheck)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [freshTimestamp, freshUntil])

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
