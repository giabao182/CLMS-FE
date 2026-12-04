import { useEffect, useState } from 'react'
import { api, ApiError } from '../../shared/api/client'
import type { ChildLocationReport, Coordinates } from '../../shared/api/types'

export const refreshInterval = 2000

interface LocationView {
  report: ChildLocationReport | null
  failed: boolean
  deadline: number | null
}

export function useLocationFeed({ childId, enabled, onUnavailable, onPosition }: {
  childId: string
  enabled: boolean
  onUnavailable: () => void
  onPosition: (position: Coordinates) => void
}) {
  const [view, setView] = useState<LocationView>({ report: null, failed: false, deadline: null })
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
        if (report.location) onPosition(report.location)
        setView((previous) => {
          const samePosition = previous.report?.location?.updatedAt === report.location?.updatedAt
          return {
            report, failed: false,
            deadline: samePosition && deadline !== null && previous.deadline !== null
              ? Math.min(deadline, previous.deadline) : deadline,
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
  }, [childId, enabled, onPosition, onUnavailable])

  const report = enabled ? view.report : null
  const freshTimestamp = report?.locationStatus === 'FRESH' ? report.location.updatedAt : null
  const deadline = view.deadline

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

  return {
    report,
    location: report?.location ?? null,
    failed: enabled && view.failed,
    fresh: Boolean(freshTimestamp && freshTimestamp !== expiredTimestamp && !view.failed),
  }
}
