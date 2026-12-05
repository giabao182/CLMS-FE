import type { OpenAlert } from '../../shared/api/types'

export const maxAlertReadAge = 5000

export interface AlertRead {
  alerts: OpenAlert[]
  readAt: number
}

export function visibleAlerts(read: AlertRead | null, now: number): OpenAlert[] {
  return read && now - read.readAt <= maxAlertReadAge ? read.alerts : []
}
