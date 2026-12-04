import { useId } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import type { GeofenceResult } from '../../shared/api/types'
import styles from '../children/ChildProfilePage.module.css'

export function MonitoringControl({ enabled, result, hasGeofence, busy, failed, error, onToggle }: {
  enabled: boolean
  result: GeofenceResult | null
  hasGeofence: boolean
  busy: boolean
  failed: boolean
  error: string
  onToggle: () => void
}) {
  const heading = useId()
  const hint = useId()
  const blocked = !enabled && !hasGeofence

  return <Card>
    <section aria-labelledby={heading}>
      <h2 id={heading}>Monitoring</h2>
      <div className={styles.statusRow} role="group" aria-label="Monitoring status">
        <StatusBadge kind="monitoring" status={enabled ? 'ON' : 'OFF'} />
        {enabled && result && <StatusBadge kind="location" status={result} />}
      </div>
      {enabled && result === 'UNKNOWN' && <p className="muted">CLMS has no usable current position for this geofence.</p>}
      {failed && <p role="alert">Monitoring status could not be refreshed. Retrying…</p>}
      <div className={styles.actions}>
        <Button variant={enabled ? 'secondary' : 'primary'} disabled={busy || blocked} onClick={onToggle}
          aria-describedby={blocked ? hint : undefined}>
          {busy ? 'Updating…' : enabled ? 'Turn monitoring off' : 'Turn monitoring on'}
        </Button>
      </div>
      {blocked && <p id={hint} className="muted">Save a geofence before turning monitoring on.</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
    </section>
  </Card>
}
