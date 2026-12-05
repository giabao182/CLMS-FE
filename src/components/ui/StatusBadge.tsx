import { CircleCheck, CircleHelp, Pause, Play, TriangleAlert } from 'lucide-react'
import type { LocationStatus, MonitoringStatus } from '../../shared/domain/types'
import styles from './StatusBadge.module.css'
import { classNames } from './classNames'

type StatusBadgeProps =
  | { kind: 'location'; status: LocationStatus }
  | { kind: 'monitoring'; status: MonitoringStatus }

const locationStates = {
  INSIDE: { label: 'Inside allowed area', icon: CircleCheck, tone: styles.inside },
  OUTSIDE: { label: 'Outside allowed area', icon: TriangleAlert, tone: styles.outside },
  UNKNOWN: { label: 'Unknown', icon: CircleHelp, tone: styles.unknown },
}
const monitoringStates = {
  ON: { label: 'Monitoring on', icon: Play, tone: styles.on },
  OFF: { label: 'Monitoring off', icon: Pause, tone: styles.off },
}

export function StatusBadge(props: StatusBadgeProps) {
  const { label, icon: Icon, tone } = props.kind === 'location'
    ? locationStates[props.status] : monitoringStates[props.status]
  return <span className={classNames(styles.badge, tone)}><Icon size={16} aria-hidden="true" />{label}</span>
}
