import type { Expiring, PolledAlert } from '../../shared/api/types'

export type ExpiringAlert = Expiring<PolledAlert>

export function visibleAlerts(alerts: ExpiringAlert[] | null, now: number): ExpiringAlert[] {
  return (alerts ?? []).filter(({ deadline }) => deadline !== null && now < deadline)
}
