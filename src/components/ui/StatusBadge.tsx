import { CircleCheck, CircleHelp, Pause, Play, TriangleAlert } from 'lucide-react'

import type { LocationStatus, MonitoringStatus } from '../../shared/domain/types'
type StatusBadgeProps =
  | { kind: 'location'; status: LocationStatus }
  | { kind: 'monitoring'; status: MonitoringStatus }

const locationStates = {
  INSIDE: { label: 'Inside allowed area', icon: CircleCheck, tone: 'success' },
  OUTSIDE: { label: 'Outside allowed area', icon: TriangleAlert, tone: 'danger' },
  UNKNOWN: { label: 'Unknown', icon: CircleHelp, tone: 'warning' },
}
const monitoringStates = {
  ON: { label: 'Monitoring on', icon: Play, tone: 'info' },
  OFF: { label: 'Monitoring off', icon: Pause, tone: 'neutral' },
}

export function StatusBadge(props: StatusBadgeProps) {
  const { label, icon: Icon, tone } = props.kind === 'location'
    ? locationStates[props.status] : monitoringStates[props.status]
  return <span className={`badge badge--${tone}`}><Icon size={14} aria-hidden="true" />{label}</span>
}
