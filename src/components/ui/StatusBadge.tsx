import { CircleCheck, CircleHelp, Pause, Play, TriangleAlert } from 'lucide-react'

import type { LocationStatus, MonitoringStatus } from '../../shared/domain/types'
type StatusBadgeProps =
  | { kind: 'location'; status: LocationStatus }
  | { kind: 'monitoring'; status: MonitoringStatus }

const locationStates = {
  INSIDE: { label: 'Trong vùng', icon: CircleCheck, tone: 'success' },
  OUTSIDE: { label: 'Ngoài vùng', icon: TriangleAlert, tone: 'danger' },
  UNKNOWN: { label: 'Không xác định', icon: CircleHelp, tone: 'warning' },
}
const monitoringStates = {
  ON: { label: 'Giám sát bật', icon: Play, tone: 'info' },
  OFF: { label: 'Giám sát tắt', icon: Pause, tone: 'neutral' },
}

export function StatusBadge(props: StatusBadgeProps) {
  const { label, icon: Icon, tone } = props.kind === 'location'
    ? locationStates[props.status] : monitoringStates[props.status]
  return <span className={`badge badge--${tone}`}><Icon size={14} aria-hidden="true" />{label}</span>
}
