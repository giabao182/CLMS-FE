import { useCallback, useState } from 'react'
import { api } from '../../shared/api/client'
import type { ChildLocationReport } from '../../shared/api/types'
import { useExpired } from '../../shared/useExpired'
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

  const read = useCallback(async (signal: AbortSignal) => {
    const report = await api.location(childId, signal)
    if (signal.aborted) return
    const { deadline } = report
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
  const expired = useExpired(current ? view.deadline : null)

  return {
    report,
    location: report?.location ?? null,
    failed: current && view.failed,
    fresh: report?.locationStatus === 'FRESH' && !expired && !view.failed,
  }
}
