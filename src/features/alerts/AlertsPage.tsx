import { useMemo, useState } from 'react'
import {
  Bell,
  Check,
  Info,
  MapPin,
  Radio,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import {
  DemoDataToolbar,
  DemoEmptyState,
  DemoErrorState,
  DemoLoadingState,
} from '../../components/DemoDataToolbar'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import type { MockDataset, MonitoringAlert } from '../../shared/domain/types'
import {
  alertKindText,
  formatCoordinates,
  formatTime,
  interruptionReasonText,
  noun,
} from '../../shared/format'
import { createMockDataset } from '../../shared/mocks/dataset'
import { useDemoDataState } from '../../shared/useDemoDataState'
import { buildAlertOverviews } from './alertsModel'
import styles from './AlertsPage.module.css'

type KindFilter = 'ALL' | MonitoringAlert['kind']
type ReadFilter = 'ALL' | 'UNREAD' | 'READ'

export function AlertsPage() {
  const [data, setData] = useState<MockDataset>(createMockDataset)
  const [isModified, setIsModified] = useState(false)
  const [kindFilter, setKindFilter] = useState<KindFilter>('ALL')
  const [readFilter, setReadFilter] = useState<ReadFilter>('ALL')
  const [statusNotice, setStatusNotice] = useState<string | null>(null)
  const { dataState, changeDataState, retry } = useDemoDataState('loaded')

  const overviews = useMemo(() => buildAlertOverviews(data), [data])

  const filtered = useMemo(
    () =>
      overviews.filter(({ alert }) => {
        if (kindFilter !== 'ALL' && alert.kind !== kindFilter) return false
        if (readFilter === 'UNREAD' && alert.readAt !== null) return false
        if (readFilter === 'READ' && alert.readAt === null) return false
        return true
      }),
    [kindFilter, overviews, readFilter],
  )

  const unreadCount = data.alerts.filter((alert) => alert.readAt === null).length
  const outsideCount = data.alerts.filter((alert) => alert.kind === 'OUTSIDE').length
  const interruptionCount = data.alerts.filter(
    (alert) => alert.kind === 'MONITORING_INTERRUPTED',
  ).length

  const resetDemo = () => {
    setData(createMockDataset())
    setIsModified(false)
    setKindFilter('ALL')
    setReadFilter('ALL')
    setStatusNotice('Restored the initial demo alerts.')
  }

  const toggleRead = (alertId: string) => {
    const target = data.alerts.find((alert) => alert.id === alertId)
    if (!target) return
    const markingRead = target.readAt === null
    setData((current) => ({
      ...current,
      alerts: current.alerts.map((alert) => {
        if (alert.id !== alertId) return alert
        return alert.readAt === null
          ? { ...alert, readAt: current.asOf }
          : { ...alert, readAt: null }
      }),
    }))
    setIsModified(true)
    setStatusNotice(
      markingRead
        ? 'Alert marked as read in local demo state. Reading an alert does not mean the child is back inside the zone or monitoring has recovered.'
        : 'Alert marked as unread in local demo state.',
    )
  }

  const markAllRead = () => {
    setData((current) => ({
      ...current,
      alerts: current.alerts.map((alert) =>
        alert.readAt === null ? { ...alert, readAt: current.asOf } : alert,
      ),
    }))
    setIsModified(true)
    setStatusNotice(
      'All demo alerts marked as read locally. Acknowledging notifications does not resolve out-of-zone or monitoring interruption states.',
    )
  }

  return (
    <>
      <PageHeader
        code="S08"
        title="Alerts"
        description="Review out-of-zone events and monitoring interruptions."
        action={
          <ButtonLink to="/tracking" variant="secondary">
            <MapPin size={18} aria-hidden="true" />
            Open tracking map
          </ButtonLink>
        }
      />

      <DemoDataToolbar
        asOf={data.asOf}
        radioName="alerts-data-state"
        dataState={dataState}
        emptyLabel="No alerts"
        extraNote="Mock does not auto-generate alerts; read toggles stay on this screen only."
        isModified={isModified}
        onReset={resetDemo}
        onChangeDataState={changeDataState}
      />

      <section aria-busy={dataState === 'loading'}>
        {dataState === 'loading' && <DemoLoadingState label="Loading alert history…" />}

        {dataState === 'error' && (
          <DemoErrorState
            title="Couldn’t load alerts"
            description="Monitoring alerts could not be loaded. This does not confirm that monitoring is normal or that there are no unread events."
            onRetry={retry}
          />
        )}

        {dataState === 'empty' && (
          <DemoEmptyState
            icon={Bell}
            title="No alerts recorded"
            description="Out-of-zone events and monitoring interruptions appear here when detected while monitoring is on."
            action={
              <ButtonLink to="/tracking" variant="secondary">
                <MapPin size={16} aria-hidden="true" />
                Open tracking map
              </ButtonLink>
            }
          />
        )}

        {dataState === 'loaded' && (
          <>
            <div className={styles.summaryRow}>
              <ul className={styles.summaryChips} aria-label="Alert summary">
                <li>
                  <Bell size={16} aria-hidden="true" />
                  <strong>{data.alerts.length}</strong> {noun(data.alerts.length, 'alert')}
                </li>
                <li>
                  <strong>{unreadCount}</strong> unread
                </li>
                <li>
                  <TriangleAlert size={16} aria-hidden="true" />
                  <strong>{outsideCount}</strong> out of zone
                </li>
                <li>
                  <Radio size={16} aria-hidden="true" />
                  <strong>{interruptionCount}</strong> monitoring{' '}
                  {noun(interruptionCount, 'interruption')}
                </li>
              </ul>

              {unreadCount > 0 && (
                <Button variant="secondary" onClick={markAllRead}>
                  <Check size={16} aria-hidden="true" />
                  Mark all as read (demo)
                </Button>
              )}
            </div>

            <div className={styles.filterBar} role="region" aria-label="Alert filters">
              <div className={styles.filterGroup}>
                <span className={styles.filterLabel}>Type:</span>
                {(
                  [
                    { value: 'ALL', label: 'All types' },
                    { value: 'OUTSIDE', label: 'Out of zone' },
                    { value: 'MONITORING_INTERRUPTED', label: 'Monitoring interruption' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={kindFilter === item.value}
                    className={`${styles.filterButton} ${
                      kindFilter === item.value ? styles.filterButtonActive : ''
                    }`}
                    onClick={() => setKindFilter(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className={styles.filterGroup}>
                <span className={styles.filterLabel}>Status:</span>
                {(
                  [
                    { value: 'ALL', label: 'All statuses' },
                    { value: 'UNREAD', label: 'Unread' },
                    { value: 'READ', label: 'Read' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={readFilter === item.value}
                    className={`${styles.filterButton} ${
                      readFilter === item.value ? styles.filterButtonActive : ''
                    }`}
                    onClick={() => setReadFilter(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <p className={styles.ackRuleNote} role="status">
              <Info size={16} aria-hidden="true" />
              <span>
                {statusNotice ??
                  'Marking an alert as read acknowledges the notification only. It does not mean the child is back inside the zone or that monitoring has recovered.'}
              </span>
            </p>

            {filtered.length === 0 ? (
              <Card>
                <p className="muted">No alerts match the selected filters.</p>
              </Card>
            ) : (
              <ul className={styles.alertList}>
                {filtered.map(({ alert, child, device, tracking, geofence }) => {
                  const isUnread = alert.readAt === null
                  const isOutside = alert.kind === 'OUTSIDE'
                  return (
                    <li key={alert.id}>
                      <article
                        className={`${styles.alertCard} ${isUnread ? styles.alertUnread : ''}`}
                      >
                        <div className={styles.alertTop}>
                          <div className={styles.alertBadges}>
                            <span
                              className={`badge ${isOutside ? 'badge--danger' : 'badge--warning'}`}
                            >
                              {isOutside ? (
                                <TriangleAlert size={14} aria-hidden="true" />
                              ) : (
                                <Radio size={14} aria-hidden="true" />
                              )}
                              {alertKindText[alert.kind]}
                            </span>
                            <span
                              className={`badge ${isUnread ? 'badge--info' : 'badge--neutral'}`}
                            >
                              {isUnread ? 'Unread' : 'Read'}
                            </span>
                          </div>
                          <time dateTime={alert.occurredAt} className="muted">
                            {formatTime(alert.occurredAt)}
                          </time>
                        </div>

                        <p className={styles.subjectLine}>
                          <strong>{child?.displayName ?? 'Unknown child'}</strong> ·{' '}
                          {device ? `${device.displayName} (${device.serialNumber})` : 'Unknown device'}
                        </p>

                        <dl className={styles.facts}>
                          <div>
                            <dt>Monitoring at event</dt>
                            <dd>
                              <StatusBadge kind="monitoring" status={alert.monitoringAtEvent} />
                            </dd>
                          </div>
                          {tracking && (
                            <div>
                              <dt>Current monitoring</dt>
                              <dd>
                                <StatusBadge kind="monitoring" status={tracking.monitoring} />
                              </dd>
                            </div>
                          )}
                          {alert.kind === 'OUTSIDE' ? (
                            <>
                              <div>
                                <dt>Permitted zone</dt>
                                <dd>{geofence?.name ?? alert.geofenceId}</dd>
                              </div>
                              <div>
                                <dt>Fix recorded at</dt>
                                <dd>{formatTime(alert.fix.recordedAt)}</dd>
                              </div>
                              <div>
                                <dt>Coordinates</dt>
                                <dd className={styles.mono}>
                                  {formatCoordinates(alert.fix.coordinates)}
                                </dd>
                              </div>
                            </>
                          ) : (
                            <div>
                              <dt>Reason</dt>
                              <dd>{interruptionReasonText[alert.reason]}</dd>
                            </div>
                          )}
                          <div>
                            <dt>Read state</dt>
                            <dd>
                              {alert.readAt === null
                                ? 'Unread'
                                : `Marked as read (${formatTime(alert.readAt)}, demo scenario timestamp)`}
                            </dd>
                          </div>
                        </dl>

                        {alert.kind === 'MONITORING_INTERRUPTED' && (
                          <p className={styles.interruptionNote}>
                            No reliable location is available to determine whether the device is
                            inside or outside the permitted area.
                          </p>
                        )}

                        <div className={styles.cardActions}>
                          <Button
                            variant="secondary"
                            className={styles.compactButton}
                            onClick={() => toggleRead(alert.id)}
                          >
                            {isUnread ? (
                              <>
                                <Check size={14} aria-hidden="true" />
                                Mark as read (demo)
                              </>
                            ) : (
                              <>
                                <RotateCcw size={14} aria-hidden="true" />
                                Mark as unread (demo)
                              </>
                            )}
                          </Button>
                          <ButtonLink
                            to="/tracking"
                            variant="secondary"
                            className={styles.compactButton}
                          >
                            <MapPin size={14} aria-hidden="true" />
                            View on tracking map
                          </ButtonLink>
                        </div>
                      </article>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="section-block" aria-labelledby="alert-types-title">
        <h2 id="alert-types-title">Alert type definitions</h2>
        <div className="alert-grid">
          <Card>
            <h3>Out of zone</h3>
            <p>
              A valid location fix is outside the permitted area while monitoring is on. Out-of-zone
              alerts are never generated when monitoring is off.
            </p>
          </Card>
          <Card>
            <h3>Monitoring interruption</h3>
            <p>
              Monitoring is on, but no reliable location is available to determine whether the
              device is inside or outside the permitted area.
            </p>
          </Card>
        </div>
      </section>
    </>
  )
}
