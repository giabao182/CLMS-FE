import type { ActiveAlert, GeofenceSnapshot, MonitoringWarning } from '../../shared/api/types'
import type { LocationStatus } from '../../shared/domain/types'

export interface MonitoringView {
  result: LocationStatus | null
  alert: ActiveAlert | null
  warning: MonitoringWarning | null
}

export function monitoringView({ snapshot, refreshFailed, fresh }: {
  snapshot: GeofenceSnapshot | null
  refreshFailed: boolean
  fresh: boolean
}): MonitoringView {
  if (!snapshot?.monitoringEnabled) return { result: null, alert: null, warning: null }
  const result = refreshFailed || (snapshot.result !== 'UNKNOWN' && !fresh) ? 'UNKNOWN' : snapshot.result
  return {
    result,
    alert: result === 'OUTSIDE' ? snapshot.activeAlert : null,
    warning: refreshFailed ? null : snapshot.monitoringWarning ?? null,
  }
}
