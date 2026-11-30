import { useMemo, useState } from 'react'
import {
  Bell,
  Info,
  Link2,
  MapPin,
  Pause,
  Play,
  Settings2,
  Smartphone,
} from 'lucide-react'
import { Link } from 'react-router'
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
import type { MockDataset } from '../../shared/domain/types'
import {
  alertKindText,
  formatCoordinates,
  formatTime,
  plural,
  unknownReasonText,
} from '../../shared/format'
import { createMockDataset } from '../../shared/mocks/dataset'
import { useDemoDataState } from '../../shared/useDemoDataState'
import {
  buildChildTrackingEntries,
  createSchematicProjector,
  SCHEMATIC_HEIGHT,
  SCHEMATIC_WIDTH,
} from './trackingModel'
import styles from './TrackingPage.module.css'

export function TrackingPage() {
  const [data, setData] = useState<MockDataset>(createMockDataset)
  const [isModified, setIsModified] = useState(false)
  const [selectedChildId, setSelectedChildId] = useState<string>('child-01')
  const [statusNotice, setStatusNotice] = useState<string | null>(null)
  const { dataState, changeDataState, retry } = useDemoDataState('loaded')

  const entries = useMemo(() => buildChildTrackingEntries(data), [data])
  const projector = useMemo(() => createSchematicProjector(data), [data])

  const selectedEntry =
    entries.find((entry) => entry.child.id === selectedChildId) ?? entries[0]

  const resetDemo = () => {
    setData(createMockDataset())
    setIsModified(false)
    setStatusNotice('Restored the initial demo scenario at the fixed mock timestamp.')
  }

  const toggleMonitoring = (deviceLinkId: string, childName: string) => {
    let nextNotice = ''
    setData((current) => {
      const nextStates = current.trackingStates.map((state) => {
        if (state.deviceLinkId !== deviceLinkId) return state
        if (state.monitoring === 'ON') {
          const preservedFix =
            state.location.status !== 'UNKNOWN' ? state.location.fix : state.lastKnownFix
          nextNotice = `Monitoring turned off in local demo for ${childName}. Location is now marked Unknown (not evaluated). Turning monitoring off does not power off or disconnect the device.`
          return {
            ...state,
            monitoring: 'OFF' as const,
            location: {
              status: 'UNKNOWN' as const,
              evaluatedAt: current.asOf,
              fix: null,
              reason: 'NOT_EVALUATED' as const,
            },
            lastKnownFix: preservedFix,
          }
        }

        // Turning monitoring on triggers an immediate evaluation request; without a backend evaluator,
        // the frontend must never infer INSIDE from coordinates alone.
        const reason = state.activeGeofenceId ? ('NO_FIX' as const) : ('NO_GEOFENCE' as const)
        nextNotice = `Monitoring turned on in local demo for ${childName}. An immediate location check would be requested, but no backend evaluator is connected so location remains Unknown.`
        return {
          ...state,
          monitoring: 'ON' as const,
          location: {
            status: 'UNKNOWN' as const,
            evaluatedAt: current.asOf,
            fix: null,
            reason,
          },
        }
      })
      return { ...current, trackingStates: nextStates }
    })
    setIsModified(true)
    if (nextNotice) setStatusNotice(nextNotice)
  }

  return (
    <>
      <PageHeader
        code="S05"
        title="Tracking map"
        description="Track device monitoring status, evaluated location, and permitted geofence boundaries."
        action={
          <ButtonLink to="/geofences">
            <Settings2 size={18} aria-hidden="true" />
            Geofences
          </ButtonLink>
        }
      />

      <DemoDataToolbar
        asOf={data.asOf}
        radioName="tracking-data-state"
        dataState={dataState}
        emptyLabel="No tracked children"
        extraNote="Local monitoring toggles do not connect to devices or sync to Dashboard."
        isModified={isModified}
        onReset={resetDemo}
        onChangeDataState={changeDataState}
      />

      <section aria-busy={dataState === 'loading'}>
        {dataState === 'loading' && (
          <DemoLoadingState label="Loading tracking overview and geofence geometry…" />
        )}

        {dataState === 'error' && (
          <DemoErrorState
            title="Couldn’t load tracking data"
            description="Monitoring statuses and locations could not be loaded. This does not mean any child’s location is unknown or any device is disconnected."
            onRetry={retry}
          />
        )}

        {dataState === 'empty' && (
          <DemoEmptyState
            icon={MapPin}
            title="No children or linked devices to track"
            description="When a device is linked to a child, monitoring status and evaluated location appear on the tracking view."
            action={
              <ButtonLink to="/devices">
                <Link2 size={16} aria-hidden="true" />
                Go to device linking
              </ButtonLink>
            }
          />
        )}

        {dataState === 'loaded' && (
          <div className={styles.layout}>
            <div className={styles.mapCard}>
              <Card className={styles.mapCard}>
                <div className={styles.mapHeader}>
                  <div>
                    <h2>Schematic coordinate plot</h2>
                    <p>
                      Demo geometry only — no live map tiles, GPS stream, or automatic freshness threshold.
                    </p>
                  </div>
                  <span className={styles.boundsTag}>{projector.boundsLabel}</span>
                </div>

                <div className={styles.canvasWrap}>
                  <svg
                    viewBox={`0 0 ${SCHEMATIC_WIDTH} ${SCHEMATIC_HEIGHT}`}
                    className={styles.svgCanvas}
                    role="img"
                    aria-label="Schematic plot of demo geofences, evaluated fixes, and last known location"
                  >
                    <defs>
                      <pattern id="tracking-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                        <path
                          d="M 40 0 L 0 0 0 40"
                          fill="none"
                          stroke="#e2e8f0"
                          strokeWidth="1"
                        />
                      </pattern>
                    </defs>
                    <rect width={SCHEMATIC_WIDTH} height={SCHEMATIC_HEIGHT} fill="url(#tracking-grid)" />

                    {data.geofences.map((zone) => {
                      const isActiveForSelected = selectedEntry?.linkedDevices.some(
                        (item) => item.activeGeofence?.id === zone.id,
                      )
                      const stroke = isActiveForSelected ? '#1d4ed8' : '#60a5fa'
                      const fill = isActiveForSelected
                        ? 'rgba(37, 99, 235, 0.14)'
                        : 'rgba(96, 165, 250, 0.08)'

                      if (zone.shape === 'CIRCLE') {
                        const center = projector.toPoint(zone.center)
                        const r = projector.metersToPixels(zone.radiusMeters)
                        return (
                          <g key={zone.id}>
                            <circle
                              cx={center.x}
                              cy={center.y}
                              r={r}
                              fill={fill}
                              stroke={stroke}
                              strokeWidth={isActiveForSelected ? 2.5 : 1.5}
                              strokeDasharray="6 4"
                            />
                            <text
                              x={center.x}
                              y={center.y - r - 8}
                              textAnchor="middle"
                              fontSize="12"
                              fontWeight="600"
                              fill="#1e40af"
                            >
                              {zone.name} ({zone.radiusMeters} m)
                            </text>
                          </g>
                        )
                      }

                      const points = zone.vertices.map((v) => projector.toPoint(v))
                      const pointsAttr = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
                      const labelAnchor = points[0]
                      return (
                        <g key={zone.id}>
                          <polygon
                            points={pointsAttr}
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={isActiveForSelected ? 2.5 : 1.5}
                            strokeDasharray="6 4"
                          />
                          <text
                            x={labelAnchor.x}
                            y={labelAnchor.y + 18}
                            fontSize="12"
                            fontWeight="600"
                            fill="#1e40af"
                          >
                            {zone.name}
                          </text>
                        </g>
                      )
                    })}

                    {entries.flatMap((entry) =>
                      entry.linkedDevices.map((item) => {
                        const tracking = item.tracking
                        if (!tracking) return null

                        const isSelected = entry.child.id === selectedEntry?.child.id
                        if (tracking.location.status !== 'UNKNOWN') {
                          const point = projector.toPoint(tracking.location.fix.coordinates)
                          const color = tracking.location.status === 'INSIDE' ? '#15803d' : '#dc2626'
                          return (
                            <g
                              key={item.link.id}
                              className={styles.markerGroup}
                              onClick={() => setSelectedChildId(entry.child.id)}
                            >
                              {isSelected && (
                                <circle
                                  cx={point.x}
                                  cy={point.y}
                                  r={18}
                                  fill="none"
                                  stroke="#2563eb"
                                  strokeWidth={2.5}
                                />
                              )}
                              <circle
                                cx={point.x}
                                cy={point.y}
                                r={10}
                                fill={color}
                                stroke="#ffffff"
                                strokeWidth={2.5}
                              />
                              <text
                                x={point.x + 14}
                                y={point.y + 4}
                                fontSize="12"
                                fontWeight="650"
                                fill="#0f172a"
                              >
                                {entry.child.displayName}
                              </text>
                            </g>
                          )
                        }

                        if (tracking.lastKnownFix) {
                          const point = projector.toPoint(tracking.lastKnownFix.coordinates)
                          return (
                            <g
                              key={item.link.id}
                              className={styles.markerGroup}
                              onClick={() => setSelectedChildId(entry.child.id)}
                            >
                              {isSelected && (
                                <circle
                                  cx={point.x}
                                  cy={point.y}
                                  r={18}
                                  fill="none"
                                  stroke="#2563eb"
                                  strokeWidth={2.5}
                                />
                              )}
                              <circle
                                cx={point.x}
                                cy={point.y}
                                r={10}
                                fill="#fffbeb"
                                stroke="#b45309"
                                strokeWidth={2.5}
                                strokeDasharray="3 2"
                              />
                              <text
                                x={point.x + 14}
                                y={point.y + 4}
                                fontSize="12"
                                fontWeight="650"
                                fill="#92400e"
                              >
                                {entry.child.displayName} (last known)
                              </text>
                            </g>
                          )
                        }

                        return null
                      }),
                    )}
                  </svg>
                </div>

                <ul className={styles.legend} aria-label="Plot legend">
                  <li>
                    <span className={styles.swatchZone} aria-hidden="true" />
                    Permitted geofence
                  </li>
                  <li>
                    <span className={styles.swatchInside} aria-hidden="true" />
                    Inside zone (evaluated fix)
                  </li>
                  <li>
                    <span className={styles.swatchOutside} aria-hidden="true" />
                    Outside zone (evaluated fix)
                  </li>
                  <li>
                    <span className={styles.swatchLastKnown} aria-hidden="true" />
                    Last known location (unconfirmed; status remains Unknown)
                  </li>
                </ul>
              </Card>

              <Card>
                <h2 className={styles.selectorTitle}>Select child</h2>
                <ul className={styles.childTabs}>
                  {entries.map((entry) => {
                    const first = entry.linkedDevices[0]
                    const statusText =
                      entry.linkedDevices.length > 1
                        ? plural(entry.linkedDevices.length, 'device')
                        : !first
                          ? 'No device linked'
                          : !first.tracking
                            ? 'No tracking state'
                            : `${first.tracking.monitoring === 'ON' ? 'Monitoring on' : 'Monitoring off'} · ${
                                first.tracking.location.status === 'INSIDE'
                                  ? 'Inside zone'
                                  : first.tracking.location.status === 'OUTSIDE'
                                    ? 'Outside zone'
                                    : 'Unknown'
                              }`
                    const selected = entry.child.id === selectedEntry?.child.id
                    return (
                      <li key={entry.child.id}>
                        <button
                          type="button"
                          className={`${styles.childButton} ${selected ? styles.childButtonSelected : ''}`}
                          aria-pressed={selected}
                          onClick={() => setSelectedChildId(entry.child.id)}
                        >
                          <span className={styles.childButtonName}>{entry.child.displayName}</span>
                          <span className={styles.childButtonMeta}>{statusText}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            </div>

            {selectedEntry && (
              <Card className={styles.detailCard}>
                <div className={styles.detailHeader}>
                  <div>
                    <p className="eyebrow">SELECTED CHILD</p>
                    <h2>{selectedEntry.child.displayName}</h2>
                  </div>
                  <ButtonLink to="/geofences" variant="secondary">
                    <Settings2 size={16} aria-hidden="true" />
                    Manage geofences
                  </ButtonLink>
                </div>

                {statusNotice && (
                  <p className={styles.actionNotice} role="status">
                    <Info size={16} aria-hidden="true" />
                    <span>{statusNotice}</span>
                  </p>
                )}

                {selectedEntry.linkedDevices.length === 0 ? (
                  <div className={styles.unlinkedBox}>
                    <p>
                      <strong>No device linked.</strong> Monitoring and location cannot be evaluated until a
                      tracking device is linked to this child.
                    </p>
                    <ButtonLink to="/devices" variant="secondary">
                      <Link2 size={16} aria-hidden="true" />
                      Link a device
                    </ButtonLink>
                  </div>
                ) : (
                  selectedEntry.linkedDevices.map((item) => {
                    const { link, device, tracking, activeGeofence, unreadAlerts } = item
                    const location = tracking?.location

                    return (
                      <section
                        key={link.id}
                        className={styles.deviceBlock}
                        aria-label={device ? `Device ${device.displayName}` : 'Linked device'}
                      >
                        <p className={styles.deviceTitle}>
                          <Smartphone size={16} aria-hidden="true" />
                          <span>{device?.displayName ?? 'Unknown device'}</span>
                          {device && <span className={styles.serial}>{device.serialNumber}</span>}
                        </p>

                        {!tracking || !location ? (
                          <p className="muted">No monitoring record is available for this link.</p>
                        ) : (
                          <>
                            <div className={styles.badges}>
                              <StatusBadge kind="monitoring" status={tracking.monitoring} />
                              <StatusBadge kind="location" status={location.status} />
                            </div>

                            <dl className={styles.facts}>
                              <div>
                                <dt>Active zone</dt>
                                <dd>{activeGeofence?.name ?? 'None'}</dd>
                              </div>
                              <div>
                                <dt>Assessed at</dt>
                                <dd>{formatTime(location.evaluatedAt)}</dd>
                              </div>
                              {location.status !== 'UNKNOWN' && (
                                <>
                                  <div>
                                    <dt>Fix recorded</dt>
                                    <dd>{formatTime(location.fix.recordedAt)}</dd>
                                  </div>
                                  <div>
                                    <dt>Coordinates</dt>
                                    <dd className={styles.mono}>
                                      {formatCoordinates(location.fix.coordinates)}
                                    </dd>
                                  </div>
                                </>
                              )}
                              {location.status === 'UNKNOWN' && (
                                <div>
                                  <dt>Reason</dt>
                                  <dd>{unknownReasonText[location.reason]}</dd>
                                </div>
                              )}
                            </dl>

                            {tracking.monitoring === 'OFF' && (
                              <p className={styles.ruleNote}>
                                Monitoring is off. This does not mean the device is powered off or
                                disconnected.
                              </p>
                            )}

                            {location.status === 'UNKNOWN' && tracking.lastKnownFix && (
                              <div className={styles.lastKnownBox}>
                                <p>
                                  <strong>Last known location</strong> ·{' '}
                                  {formatTime(tracking.lastKnownFix.recordedAt)}
                                </p>
                                <p className={styles.mono}>
                                  {formatCoordinates(tracking.lastKnownFix.coordinates)}
                                </p>
                                <p>This is not confirmed as the current location.</p>
                              </div>
                            )}

                            {unreadAlerts.length > 0 && (
                              <div className={styles.alertBox}>
                                <Bell size={15} aria-hidden="true" />
                                <span>
                                  {plural(unreadAlerts.length, 'unread alert')}:{' '}
                                  {unreadAlerts.map((alert) => alertKindText[alert.kind]).join(', ')}
                                </span>
                                <Link to="/alerts">Open alerts</Link>
                              </div>
                            )}

                            <div className={styles.actionsRow}>
                              <Button
                                variant="secondary"
                                onClick={() =>
                                  toggleMonitoring(link.id, selectedEntry.child.displayName)
                                }
                              >
                                {tracking.monitoring === 'ON' ? (
                                  <>
                                    <Pause size={16} aria-hidden="true" />
                                    Turn monitoring off (demo)
                                  </>
                                ) : (
                                  <>
                                    <Play size={16} aria-hidden="true" />
                                    Turn monitoring on (demo)
                                  </>
                                )}
                              </Button>
                            </div>
                          </>
                        )}
                      </section>
                    )
                  })
                )}
              </Card>
            )}
          </div>
        )}
      </section>

      <Card className="section-block status-reference">
        <h2>Status rules in this demo</h2>
        <p className="muted">
          Monitoring state and location assessment are independent. Turning monitoring on requests
          a backend evaluation; coordinates alone do not confirm Inside zone.
        </p>
        <div className="status-row">
          <strong>Monitoring</strong>
          <StatusBadge kind="monitoring" status="ON" />
          <StatusBadge kind="monitoring" status="OFF" />
        </div>
        <div className="status-row">
          <strong>Location</strong>
          <StatusBadge kind="location" status="INSIDE" />
          <StatusBadge kind="location" status="OUTSIDE" />
          <StatusBadge kind="location" status="UNKNOWN" />
        </div>
        <p className={`muted ${styles.referenceNote}`}>
          A child with Monitoring on can still show Unknown, and Last known location never
          replaces Unknown.
        </p>
      </Card>
    </>
  )
}
