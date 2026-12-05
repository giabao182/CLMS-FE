import { useId, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { StatusBadge } from '../../components/ui/StatusBadge'
import type { LocationStatus } from '../../shared/domain/types'
import { monitoringNeedsGeofence } from './geofenceMessages'
import styles from './Geofence.module.css'

export function MonitoringControl({ enabled, result, hasGeofence, busy, failed, error, onToggle, children }: {
  enabled: boolean
  result: LocationStatus | null
  hasGeofence: boolean
  busy: boolean
  failed: boolean
  error: string
  onToggle: () => void
  children: ReactNode
}) {
  const hint = useId()
  const blocked = !enabled && !hasGeofence

  return <>
    <div className={styles.statusRow} role="group" aria-label="Monitoring status">
      <StatusBadge kind="monitoring" status={enabled ? 'ON' : 'OFF'} />
      {enabled && result && <StatusBadge kind="location" status={result} />}
    </div>
    {enabled && result === 'UNKNOWN' && <p className="muted">CLMS cannot confirm where your child is right now.</p>}
    {failed && <Notice tone="warning" role="alert">Monitoring status could not be refreshed. Retrying…</Notice>}
    {children}
    <div className={styles.actions}>
      <Button variant={enabled ? 'secondary' : 'primary'} disabled={busy || blocked} onClick={onToggle}
        aria-describedby={blocked ? hint : undefined}>
        {enabled ? 'Turn monitoring off' : 'Turn monitoring on'}
      </Button>
    </div>
    {blocked && <p id={hint} className="muted">{monitoringNeedsGeofence}</p>}
    {error && <Notice tone="danger" role="alert">{error}</Notice>}
  </>
}
