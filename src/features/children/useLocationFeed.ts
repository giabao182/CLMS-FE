import { useCallback, useEffect, useState } from 'react'
import { api } from '../../shared/api/client'
import type { ChildLocationReport } from '../../shared/api/types'
import { useRefreshLoop } from '../../shared/useRefreshLoop'

interface LocationView {
  pairedAt: string | null
  report: ChildLocationReport | null
  failed: boolean
  deadline: number | null
}

export function useLocationFeed({ childId, pairedAt, onUnavailable }: {
  childId: string
  pairedAt: string | null
  onUnavailable: () => void
}) {
  const enabled = pairedAt !== null
  const [view, setView] = useState<LocationView>({ pairedAt: null, report: null, failed: false, deadline: null })
  const [expiredTimestamp, setExpiredTimestamp] = useState<string | null>(null)

  const read = useCallback(async (signal: AbortSignal) => {
    const { report, freshForMs } = await api.location(childId, signal)
    if (signal.aborted) return
    const deadline = freshForMs === null ? null : performance.now() + freshForMs
    setView((previous) => {
      const samePosition = previous.pairedAt === pairedAt && previous.report?.location?.updatedAt === report.location?.updatedAt
      return {
        pairedAt, report, failed: false,
        deadline: samePosition && deadline !== null && previous.deadline !== null
          ? Math.min(deadline, previous.deadline) : deadline,
      }
    })
  }, [childId, pairedAt])
  const onFailure = useCallback(() => setView((previous) => ({ ...previous, failed: true })), [])
  useRefreshLoop({ enabled, read, onUnavailable, onFailure })

  const current = enabled && view.pairedAt === pairedAt
  const report = current ? view.report : null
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
    failed: current && view.failed,
    fresh: Boolean(freshTimestamp && freshTimestamp !== expiredTimestamp && !view.failed),
  }
}
