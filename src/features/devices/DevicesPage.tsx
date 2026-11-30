import { useId, useMemo, useRef, useState, type SubmitEvent } from 'react'
import { Info, Link2, MapPin, Smartphone, Unlink, Users } from 'lucide-react'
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
import { formatTime, noun } from '../../shared/format'
import { createMockDataset } from '../../shared/mocks/dataset'
import { useDemoDataState } from '../../shared/useDemoDataState'
import { buildDeviceOverviews, getUnlinkedChildren } from './deviceModel'
import styles from './DevicesPage.module.css'

export function DevicesPage() {
  const [data, setData] = useState<MockDataset>(createMockDataset)
  const [isModified, setIsModified] = useState(false)
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('device-05')
  const [selectedChildId, setSelectedChildId] = useState<string>('child-05')
  const [formErrors, setFormErrors] = useState<{ device?: string; child?: string }>({})
  const [statusNotice, setStatusNotice] = useState<string | null>(null)
  const [nextLinkIndex, setNextLinkIndex] = useState(10)
  const deviceSelectRef = useRef<HTMLSelectElement>(null)
  const childSelectRef = useRef<HTMLSelectElement>(null)
  const deviceFieldId = useId()
  const childFieldId = useId()
  const { dataState, changeDataState, retry } = useDemoDataState('loaded')

  const overviews = useMemo(() => buildDeviceOverviews(data), [data])
  const unlinkedDevices = useMemo(
    () => overviews.filter((item) => !item.link).map((item) => item.device),
    [overviews],
  )
  const unlinkedChildren = useMemo(() => getUnlinkedChildren(data), [data])

  const selectedChildHasLink = useMemo(
    () => data.deviceLinks.some((link) => link.childId === selectedChildId),
    [data.deviceLinks, selectedChildId],
  )

  const resetDemo = () => {
    const fresh = createMockDataset()
    setData(fresh)
    setIsModified(false)
    setSelectedDeviceId('device-05')
    setSelectedChildId('child-05')
    setFormErrors({})
    setNextLinkIndex(10)
    setStatusNotice('Restored the initial demo devices and links.')
  }

  const handleLinkSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: { device?: string; child?: string } = {}
    const device = unlinkedDevices.find((item) => item.id === selectedDeviceId)
    const child = data.children.find((item) => item.id === selectedChildId)

    if (!device) nextErrors.device = 'Select an unlinked device.'
    if (!child) nextErrors.child = 'Select a child.'
    setFormErrors(nextErrors)
    if (!device) {
      deviceSelectRef.current?.focus()
      return
    }
    if (!child) {
      childSelectRef.current?.focus()
      return
    }

    const linkId = `link-demo-${nextLinkIndex}`
    setData((current) => {
      const nextLinks = [
        ...current.deviceLinks,
        { id: linkId, childId: child.id, deviceId: device.id, linkedAt: current.asOf },
      ]
      const nextTracking = [
        ...current.trackingStates,
        {
          deviceLinkId: linkId,
          monitoring: 'OFF' as const,
          activeGeofenceId: null,
          location: {
            status: 'UNKNOWN' as const,
            evaluatedAt: current.asOf,
            fix: null,
            reason: 'NOT_EVALUATED' as const,
          },
          lastKnownFix: null,
        },
      ]
      return { ...current, deviceLinks: nextLinks, trackingStates: nextTracking }
    })

    setNextLinkIndex((value) => value + 1)
    setIsModified(true)
    const remainingUnlinked = unlinkedDevices.filter((item) => item.id !== device.id)
    setSelectedDeviceId(remainingUnlinked[0]?.id ?? '')
    setStatusNotice(
      `Linked "${device.displayName}" to "${child.displayName}" in local demo state (scenario timestamp). Device pairing, hardware verification, and ownership rules are not implemented.`,
    )
  }

  const handleUnlink = (linkId: string, deviceName: string, childName: string) => {
    setData((current) => ({
      ...current,
      deviceLinks: current.deviceLinks.filter((link) => link.id !== linkId),
      trackingStates: current.trackingStates.filter((state) => state.deviceLinkId !== linkId),
      alerts: current.alerts.filter((alert) => alert.deviceLinkId !== linkId),
    }))
    setIsModified(true)
    setStatusNotice(
      `Unlinked "${deviceName}" from "${childName}" in local demo state. No hardware reset or backend sync occurred.`,
    )
  }

  const chooseDeviceForLink = (deviceId: string) => {
    setSelectedDeviceId(deviceId)
    setFormErrors((prev) => ({ ...prev, device: undefined }))
    deviceSelectRef.current?.focus()
  }

  const chooseChildForLink = (childId: string) => {
    setSelectedChildId(childId)
    setFormErrors((prev) => ({ ...prev, child: undefined }))
    if (!selectedDeviceId && unlinkedDevices[0]) {
      setSelectedDeviceId(unlinkedDevices[0].id)
    }
    deviceSelectRef.current?.focus()
  }

  return (
    <>
      <PageHeader
        code="S07"
        title="Device linking"
        description="Manage links between tracking devices and children."
        action={
          <ButtonLink to="/tracking" variant="secondary">
            <MapPin size={18} aria-hidden="true" />
            Open tracking map
          </ButtonLink>
        }
      />

      <DemoDataToolbar
        asOf={data.asOf}
        radioName="devices-data-state"
        dataState={dataState}
        emptyLabel="No devices"
        extraNote="Linking changes update local page state only and do not connect to real devices."
        isModified={isModified}
        onReset={resetDemo}
        onChangeDataState={changeDataState}
      />

      <section aria-busy={dataState === 'loading'}>
        {dataState === 'loading' && <DemoLoadingState label="Loading devices and child links…" />}

        {dataState === 'error' && (
          <DemoErrorState
            title="Couldn’t load devices"
            description="Device lists and link records could not be loaded. This does not mean any device has been unlinked or powered off."
            onRetry={retry}
          />
        )}

        {dataState === 'empty' && (
          <DemoEmptyState
            icon={Smartphone}
            title="No devices in this demo account"
            description="When tracking devices are registered, they appear here so you can link them to children."
            action={
              <ButtonLink to="/dashboard" variant="secondary">
                Back to overview
              </ButtonLink>
            }
          />
        )}

        {dataState === 'loaded' && (
          <>
            <ul className={styles.summary} aria-label="Device summary">
              <li>
                <Smartphone size={16} aria-hidden="true" />
                <strong>{data.devices.length}</strong> {noun(data.devices.length, 'device')}
              </li>
              <li>
                <Link2 size={16} aria-hidden="true" />
                <strong>{data.deviceLinks.length}</strong> linked
              </li>
              <li>
                <Unlink size={16} aria-hidden="true" />
                <strong>{unlinkedDevices.length}</strong> unlinked
              </li>
              <li>
                <Users size={16} aria-hidden="true" />
                <strong>{unlinkedChildren.length}</strong>{' '}
                {unlinkedChildren.length === 1 ? 'child without a device' : 'children without a device'}
              </li>
            </ul>

            {statusNotice && (
              <p className={styles.statusNotice} role="status">
                <Info size={16} aria-hidden="true" />
                <span>{statusNotice}</span>
              </p>
            )}

            <div className={styles.layout}>
              <div className={styles.column}>
                <Card>
                  <div className={styles.sectionHeader}>
                    <h2>Devices ({overviews.length})</h2>
                    <span className="muted">Demo inventory</span>
                  </div>

                  <ul className={styles.deviceList}>
                    {overviews.map(({ device, link, child, tracking }) => (
                      <li key={device.id} className={styles.deviceCard}>
                        <div className={styles.deviceTop}>
                          <div className={styles.deviceIdentity}>
                            <Smartphone size={16} aria-hidden="true" />
                            <h3>{device.displayName}</h3>
                            <span className={styles.serial}>{device.serialNumber}</span>
                          </div>
                          {link ? (
                            <span className="badge badge--info">Linked</span>
                          ) : (
                            <span className="badge badge--neutral">Unlinked</span>
                          )}
                        </div>

                        <dl className={styles.meta}>
                          <div>
                            <dt>Linked child</dt>
                            <dd>{child ? child.displayName : 'Not linked to any child'}</dd>
                          </div>
                          {link && (
                            <div>
                              <dt>Linked at</dt>
                              <dd>{formatTime(link.linkedAt)}</dd>
                            </div>
                          )}
                          {tracking && (
                            <div>
                              <dt>Monitoring</dt>
                              <dd>
                                <StatusBadge kind="monitoring" status={tracking.monitoring} />
                              </dd>
                            </div>
                          )}
                        </dl>

                        <p className={styles.ruleNote}>
                          {tracking
                            ? 'Monitoring status does not indicate device power or network connectivity.'
                            : 'Hardware power and network connectivity are not connected in this demo.'}
                        </p>

                        <div className={styles.cardActions}>
                          {link ? (
                            <Button
                              variant="secondary"
                              className={styles.compactButton}
                              onClick={() =>
                                handleUnlink(
                                  link.id,
                                  device.displayName,
                                  child?.displayName ?? 'child',
                                )
                              }
                            >
                              <Unlink size={14} aria-hidden="true" />
                              Unlink (demo)
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              className={styles.compactButton}
                              onClick={() => chooseDeviceForLink(device.id)}
                            >
                              <Link2 size={14} aria-hidden="true" />
                              Select to link
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>

                <Card>
                  <div className={styles.sectionHeader}>
                    <h2>Children without a linked device ({unlinkedChildren.length})</h2>
                  </div>

                  {unlinkedChildren.length === 0 ? (
                    <p className="muted">Every child in this demo view has at least one linked device.</p>
                  ) : (
                    <ul className={styles.unlinkedChildList}>
                      {unlinkedChildren.map((child) => (
                        <li key={child.id} className={styles.unlinkedChildCard}>
                          <div>
                            <h3>{child.displayName}</h3>
                            <p className="muted">
                              Monitoring and location stay unavailable until a device is linked.
                            </p>
                          </div>
                          <Button
                            variant="secondary"
                            className={styles.compactButton}
                            disabled={unlinkedDevices.length === 0}
                            onClick={() => chooseChildForLink(child.id)}
                          >
                            {unlinkedDevices.length === 0
                              ? 'No unlinked device'
                              : 'Choose for linking'}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>

              <Card>
                <div className={styles.sectionHeader}>
                  <h2>Link a device (demo)</h2>
                </div>

                {unlinkedDevices.length === 0 ? (
                  <p className="muted">
                    All devices in this demo are currently linked. Unlink a device or click Reset mock
                    data to test linking again.
                  </p>
                ) : (
                  <form noValidate className={styles.form} onSubmit={handleLinkSubmit}>
                    <div className={styles.selectField}>
                      <label htmlFor={deviceFieldId}>Unlinked device</label>
                      <select
                        ref={deviceSelectRef}
                        id={deviceFieldId}
                        className={styles.select}
                        value={selectedDeviceId}
                        aria-invalid={formErrors.device ? true : undefined}
                        onChange={(event) => {
                          setSelectedDeviceId(event.target.value)
                          setFormErrors((prev) => ({ ...prev, device: undefined }))
                        }}
                      >
                        <option value="">Select a device…</option>
                        {unlinkedDevices.map((device) => (
                          <option key={device.id} value={device.id}>
                            {device.displayName} ({device.serialNumber})
                          </option>
                        ))}
                      </select>
                      {formErrors.device && (
                        <p className={styles.selectError} role="alert">
                          {formErrors.device}
                        </p>
                      )}
                    </div>

                    <div className={styles.selectField}>
                      <label htmlFor={childFieldId}>Child</label>
                      <select
                        ref={childSelectRef}
                        id={childFieldId}
                        className={styles.select}
                        value={selectedChildId}
                        aria-invalid={formErrors.child ? true : undefined}
                        onChange={(event) => {
                          setSelectedChildId(event.target.value)
                          setFormErrors((prev) => ({ ...prev, child: undefined }))
                        }}
                      >
                        <option value="">Select a child…</option>
                        {data.children.map((child) => {
                          const hasLink = data.deviceLinks.some((link) => link.childId === child.id)
                          return (
                            <option key={child.id} value={child.id}>
                              {child.displayName} {hasLink ? '(already has a linked device)' : '(unlinked)'}
                            </option>
                          )
                        })}
                      </select>
                      {selectedChildHasLink && (
                        <p className={styles.selectHint}>
                          Note: this child already has a linked device. Limits on devices per child
                          have not been finalized for the backend.
                        </p>
                      )}
                      {formErrors.child && (
                        <p className={styles.selectError} role="alert">
                          {formErrors.child}
                        </p>
                      )}
                    </div>

                    <p className={styles.ruleNote}>
                      Demo only: newly linked devices start with Monitoring off and Unknown (not
                      evaluated). Ownership verification and pairing happen on the backend.
                    </p>

                    <Button type="submit">
                      <Link2 size={16} aria-hidden="true" />
                      Link device (demo)
                    </Button>
                  </form>
                )}
              </Card>
            </div>
          </>
        )}
      </section>
    </>
  )
}
