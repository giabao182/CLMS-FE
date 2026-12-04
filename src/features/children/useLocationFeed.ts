import { useCallback, useEffect, useState } from 'react'
import { api } from '../../shared/api/client'
import type { ChildLocationReport, Coordinates } from '../../shared/api/types'
import { useRefreshLoop } from '../../shared/useRefreshLoop'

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

  const read = useCallback(async (signal: AbortSignal) => {
    const { report, freshForMs } = await api.location(childId, signal)
    if (signal.aborted) return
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
  }, [childId, onPosition])
  const onFailure = useCallback(() => setView((previous) => ({ ...previous, failed: true })), [])
  useRefreshLoop({ enabled, read, onUnavailable, onFailure })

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
