import type { ActiveAlert, GeofenceSnapshot, MonitoringWarning } from '../../shared/api/types'
import type { LocationStatus } from '../../shared/domain/types'

export interface MonitoringView {
  result: LocationStatus | null
  alert: ActiveAlert | null
  warning: MonitoringWarning | null
}

export function monitoringView({ snapshot, refreshFailed, fresh, resultFresh }: {
  snapshot: GeofenceSnapshot | null
  refreshFailed: boolean
  fresh: boolean
  resultFresh: boolean
}): MonitoringView {
  if (!snapshot?.monitoringEnabled) return { result: null, alert: null, warning: null }
  const current = fresh && resultFresh
  const result = refreshFailed || (snapshot.result !== 'UNKNOWN' && !current) ? 'UNKNOWN' : snapshot.result
  return {
    result,
    alert: result === 'OUTSIDE' ? snapshot.activeAlert : null,
    warning: refreshFailed ? null : snapshot.monitoringWarning ?? null,
  }
}
