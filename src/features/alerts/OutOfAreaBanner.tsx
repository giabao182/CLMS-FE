import { TriangleAlert } from 'lucide-react'
import type { ActiveAlert } from '../../shared/api/types'
import { formatTimestamp } from '../children/formatTimestamp'
import styles from './OutOfAreaBanner.module.css'

export function OutOfAreaBanner({ childName, alert }: { childName: string; alert: ActiveAlert }) {
  const { lat, lon, updatedAt } = alert.location
  return <section role="alert" aria-label="Out-of-area alert" className={styles.banner}>
    <h2><TriangleAlert size={20} aria-hidden="true" />{childName} is outside the geofence</h2>
    <p>Position when the alert opened: {lat}, {lon}</p>
    <p>Reported <time dateTime={updatedAt}>{formatTimestamp(updatedAt)}</time></p>
  </section>
}
