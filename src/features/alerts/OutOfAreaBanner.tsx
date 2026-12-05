import type { ReactNode } from 'react'
import { Notice } from '../../components/ui/Notice'
import type { OpenAlert } from '../../shared/api/types'
import { formatTimestamp } from '../children/formatTimestamp'
import styles from './OutOfAreaBanner.module.css'

export function OutOfAreaBanner({ alert, action }: { alert: OpenAlert; action?: ReactNode }) {
  const { lat, lon, updatedAt } = alert.location
  return <Notice tone="danger" role="alert" aria-label="Out-of-area alert" className={styles.banner}
    title={`${alert.childName} is outside the allowed area`}>
    <p>Location when the alert started: {lat}, {lon}</p>
    <p>Reported <time dateTime={updatedAt}>{formatTimestamp(updatedAt)}</time></p>
    {action && <div className={styles.action}>{action}</div>}
  </Notice>
}
