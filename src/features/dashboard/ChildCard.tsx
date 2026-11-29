import { useId } from 'react'
import { Link } from 'react-router'
import { Bell, Link2, MapPin, Smartphone } from 'lucide-react'
import { ButtonLink } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { alertKindText, formatCoordinates, formatTime, plural, unknownReasonText, type ChildOverview, type LinkedDeviceOverview } from './overview'
import styles from './DashboardPage.module.css'

export function ChildCard({ overview }: { overview: ChildOverview }) {
  const titleId = useId()
  const { child, linkedDevices } = overview
  return (
    <article className={styles.childCard} aria-labelledby={titleId}>
      <header className={styles.childHeader}>
        <h3 id={titleId}>{child.displayName}</h3>
        {linkedDevices.length > 1 && <span className="pill">{plural(linkedDevices.length, 'device')}</span>}
      </header>

      {linkedDevices.length === 0 ? (
        <div className={styles.unlinked}>
          <p className={styles.unlinkedTitle}><Link2 size={16} aria-hidden="true" />No device linked</p>
          <p className="muted">Monitoring and location are not available until a device is linked to this child.</p>
          <ButtonLink to="/devices" variant="secondary" className={styles.cardAction}>
            Link a device<span className={styles.srOnly}> to {child.displayName}</span>
          </ButtonLink>
        </div>
      ) : (
        <>
          {linkedDevices.map((item) => <LinkedDevice key={item.link.id} item={item} childName={child.displayName} />)}
          <ButtonLink to="/tracking" variant="secondary" className={styles.cardAction}>
            <MapPin size={16} aria-hidden="true" />View on tracking map<span className={styles.srOnly}> for {child.displayName}</span>
          </ButtonLink>
        </>
      )}
    </article>
  )
}

function LinkedDevice({ item, childName }: { item: LinkedDeviceOverview; childName: string }) {
  const { device, tracking, activeGeofence, unreadAlerts } = item
  const location = tracking?.location
  return (
    <section className={styles.device} aria-label={device ? `Device ${device.displayName}` : 'Linked device'}>
      <p className={styles.deviceName}>
        <Smartphone size={16} aria-hidden="true" />
        <span>{device?.displayName ?? 'Unknown device'}</span>
        {device && <span className={styles.serial}>{device.serialNumber}</span>}
      </p>

      {!tracking || !location ? (
        <p className="muted">No monitoring information is available for this device.</p>
      ) : (
        <>
          <div className={styles.badges}>
            <StatusBadge kind="monitoring" status={tracking.monitoring} />
            <StatusBadge kind="location" status={location.status} />
          </div>

          <dl className={styles.details}>
            <div><dt>Active zone</dt><dd>{activeGeofence?.name ?? 'None'}</dd></div>
            <div><dt>Assessed</dt><dd>{formatTime(location.evaluatedAt)}</dd></div>
            {location.status !== 'UNKNOWN' && (
              <div><dt>Location recorded</dt><dd>{formatTime(location.fix.recordedAt)}</dd></div>
            )}
            {location.status === 'UNKNOWN' && (
              <div><dt>Reason</dt><dd>{unknownReasonText[location.reason]}</dd></div>
            )}
          </dl>

          {tracking.monitoring === 'OFF' && (
            <p className={styles.note}>Monitoring is off. This does not mean the device is powered off or disconnected.</p>
          )}

          {location.status === 'UNKNOWN' && tracking.lastKnownFix && (
            <div className={styles.lastKnown}>
              <p><strong>Last known location</strong> · {formatTime(tracking.lastKnownFix.recordedAt)}</p>
              <p className={styles.coordinates}>{formatCoordinates(tracking.lastKnownFix.coordinates)}</p>
              <p className={styles.note}>This is not confirmed as the current location.</p>
            </div>
          )}
        </>
      )}

      {unreadAlerts.length > 0 && (
        <p className={styles.alertLine}>
          <Bell size={15} aria-hidden="true" />
          <span>{plural(unreadAlerts.length, 'unread alert')}: {unreadAlerts.map((alert) => alertKindText[alert.kind]).join(', ')}</span>
          <Link to="/alerts">View alerts<span className={styles.srOnly}> for {childName}</span></Link>
        </p>
      )}
    </section>
  )
}
