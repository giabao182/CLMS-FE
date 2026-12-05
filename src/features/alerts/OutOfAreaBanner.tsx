import { Notice } from '../../components/ui/Notice'
import type { ActiveAlert } from '../../shared/api/types'
import { formatTimestamp } from '../children/formatTimestamp'
import styles from '../children/ChildProfilePage.module.css'

export function OutOfAreaBanner({ childName, alert }: { childName: string; alert: ActiveAlert }) {
  const { lat, lon, updatedAt } = alert.location
  return <Notice tone="danger" role="alert" aria-label="Out-of-area alert" className={styles.banner}
    title={`${childName} is outside the allowed area`}>
    <p>Location when the alert started: {lat}, {lon}</p>
    <p>Reported <time dateTime={updatedAt}>{formatTimestamp(updatedAt)}</time></p>
  </Notice>
}
