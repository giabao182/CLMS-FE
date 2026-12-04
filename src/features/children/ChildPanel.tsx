import { useEffect, useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { api, ApiError, errorText } from '../../shared/api/client'
import { applyMonitoringSnapshot } from '../../shared/childController'
import { useSession } from '../../shared/sessionContext'
import { useChildData } from '../../shared/useChildData'
import { formatTimestamp, locationView } from '../../shared/locationView'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { CoordinateMap } from '../../components/CoordinateMap'
import { GeofenceEditor } from '../geofences/GeofenceEditor'
import type { ChildPage } from './ChildWorkspace'
import styles from './ChildPanel.module.css'

export function ChildPanel({ id, page }: { id: string; page: ChildPage }) {
  const resource = useChildData(id)
  const session = useSession()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [confirmPair, setConfirmPair] = useState(false)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [])

  const rename = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim() || name.trim().length > 100) {
      resource.clearActionError()
      setNotice('')
      setFormError('Enter a name with 1–100 characters.')
      return
    }
    setFormError('')
    setNotice('')
    const outcome = await resource.run(
      (signal) => api.rename(id, name.trim(), signal),
      {
        apply: (current, profile) => ({ ...current, profile }),
        onSuccess: (profile) => session.syncChild(profile),
        formatError: (failure) => failure instanceof ApiError && failure.status === 400
          ? 'Enter a display name with 1–100 characters.'
          : errorText(failure),
      },
    )
    if (outcome !== 'failed') {
      setName('')
      setNotice(outcome === 'synced' ? 'Name saved.' : 'Name saved, but latest child details could not be refreshed.')
      await session.refresh().catch(() => {})
    }
  }
  const pair = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalized = code.trim().toUpperCase()
    if (!/^[0-9A-HJKMNP-TV-Z]{12}$/.test(normalized)) {
      resource.clearActionError()
      setNotice('')
      setFormError('Enter the 12-character pairing code supplied by the demo team.')
      return
    }
    if (!confirmPair) {
      resource.clearActionError()
      setNotice('')
      setFormError('Confirm that this code belongs to the physical device for this child.')
      return
    }
    setFormError('')
    setNotice('')
    const outcome = await resource.run(
      (signal) => api.pair(id, normalized, signal),
      {
        apply: (current, response) => ({ ...current, pairing: response.pairing }),
        formatError: (failure) => failure instanceof ApiError && failure.status === 400
          ? 'This pairing code is invalid, expired, already used or not issued for this child.'
          : failure instanceof ApiError && failure.status === 409
            ? 'This child or device is already paired. Refresh to check the current pairing.'
            : errorText(failure),
      },
    )
    if (outcome !== 'failed') {
      setCode('')
      setConfirmPair(false)
      setNotice(outcome === 'synced' ? 'Device paired.' : 'Device paired, but latest child details could not be refreshed.')
    }
  }

  if (resource.loading) return <p role="status">Loading child details…</p>
  const data = resource.data
  if (!data) return <Card><p role="alert">{resource.readError || resource.actionError || 'Child details are unavailable.'}</p>
    {!resource.unavailable && <Button onClick={() => void resource.refresh(true)}>Try again</Button>}</Card>
  const view = locationView(data, Math.max(now, resource.fetchedAt, data.monitoringWriteAt ?? 0), Boolean(resource.readError))
  const path = (route: string) => `${route}?child=${encodeURIComponent(id)}`
  const activeActionError = formError || (page === 'geofences' ? '' : resource.actionError)

  return <section className={styles.workspace} aria-label="Selected child" aria-busy={resource.busy}>
    {resource.readError && <Card><p role="alert">{resource.readError}</p><Button variant="secondary" disabled={resource.busy} onClick={() => void resource.refresh(true)}>Refresh</Button></Card>}
    {activeActionError && <p role="alert" className="field-error">{activeActionError}</p>}
    {notice && <p role="status">{notice}</p>}
    <Card>
      <h2>{data.profile.displayName}</h2>
      <div className="status-row"><StatusBadge kind="monitoring" status={data.snapshot.monitoringEnabled ? 'ON' : 'OFF'} />
        {view.result && <StatusBadge kind="location" status={view.result} />}</div>
      {!view.result && <p className="muted">Location assessment is off.</p>}
      {view.result === 'UNKNOWN' && <p role="status">{!view.consistent && !resource.readError ? 'Location updated while reading. Refreshing to verify assessment.' : 'Current position cannot be determined from trustworthy fresh data.'}</p>}
      {data.location ? <div className={view.fresh ? styles.currentLocation : styles.lastLocation}><strong>{view.fresh ? 'Current location' : 'Last known location'}</strong>
        <p>{data.location.lat}, {data.location.lon}</p><time dateTime={data.location.updatedAt}>{formatTimestamp(data.location.updatedAt)}</time>
      </div> : <p>No location has been received.</p>}
      {page === 'tracking' && <CoordinateMap location={data.location} fresh={view.fresh} geofence={data.snapshot.geofence} />}
      {page === 'tracking' && <div className="status-row">
        <Button disabled={resource.busy || (!data.snapshot.monitoringEnabled && !data.snapshot.geofence)} onClick={() => {
          setFormError('')
          setNotice('')
          void resource.run(
            (signal) => api.monitor(id, !data.snapshot.monitoringEnabled, signal),
            {
              apply: applyMonitoringSnapshot,
              formatError: (failure) => failure instanceof ApiError && failure.status === 409
                ? 'Save a geofence before enabling monitoring.'
                : errorText(failure),
            },
          ).then((outcome) => {
            if (outcome !== 'failed') {
              setNotice(outcome === 'synced' ? 'Monitoring setting saved.' : 'Monitoring setting saved, but latest child details could not be refreshed.')
            }
          })
        }}>{resource.busy ? 'Saving…' : data.snapshot.monitoringEnabled ? 'Turn monitoring off' : 'Turn monitoring on'}</Button>
        <ButtonLink variant="secondary" to={path('/geofences')}>Edit geofence</ButtonLink>
        {!data.snapshot.geofence && <p>Save a geofence before enabling monitoring.</p>}
      </div>}
    </Card>
    {(page === 'tracking' || page === 'alerts') && <Card>
      <h2>Current out-of-area alert</h2>
      {view.alert ? <div role="alert" aria-label="Active alert" className={styles.activeAlert} key={view.alert.id}>
        <h3>{data.profile.displayName} · Outside zone</h3>
        <p>Episode opening location: {view.alert.location.lat}, {view.alert.location.lon}</p>
        <time dateTime={view.alert.location.updatedAt}>{formatTimestamp(view.alert.location.updatedAt)}</time>
        <p className="muted">Alert ID: {view.alert.id}</p>
      </div> : <p>{resource.readError ? 'Alert status could not be refreshed.' : view.result === 'UNKNOWN' ? 'Monitoring is uncertain. An outside episode cannot currently be confirmed.' : 'No current out-of-area alert.'}</p>}
      {page === 'alerts' && <p className="muted">Demo 1 provides the current episode. Alert history and read/unread actions are unavailable.</p>}
    </Card>}
    {page === 'devices' && <Card>
      <h2>Child details</h2>
      <form noValidate onSubmit={rename} className="integration-form">
        <Input label="New display name" name="displayName" value={name} placeholder={data.profile.displayName} maxLength={100} onChange={(event) => { setName(event.target.value); if (formError) setFormError(''); resource.clearActionError() }} disabled={resource.busy} required />
        <Button type="submit" disabled={resource.busy}>Save name</Button>
      </form>
    </Card>}
    {page === 'devices' && <Card>
      <h2>Paired device</h2>
      {data.pairing ? <dl aria-label="Pairing details" className={styles.pairingDetails}><dt>Device ID</dt><dd>{data.pairing.deviceId}</dd><dt>Thing ID</dt><dd>{data.pairing.thingId}</dd><dt>Paired at</dt><dd>{formatTimestamp(data.pairing.pairedAt)}</dd></dl>
        : <><p>No device paired. Ask the demo team for a single-use code for this child.</p>
          <form noValidate onSubmit={pair} className="integration-form">
            <Input label="Pairing code" name="pairingCode" value={code} maxLength={32} autoComplete="off" onChange={(event) => { setCode(event.target.value); if (formError) setFormError(''); resource.clearActionError() }} disabled={resource.busy} required />
            <label><input type="checkbox" checked={confirmPair} disabled={resource.busy} onChange={(event) => { setConfirmPair(event.target.checked); if (formError) setFormError(''); resource.clearActionError() }} /> I confirm this code is for the physical device carried by {data.profile.displayName}.</label>
            <Button type="submit" disabled={resource.busy}>{resource.busy ? 'Pairing…' : 'Pair device'}</Button>
          </form></>}
    </Card>}
    {page === 'geofences' && <GeofenceEditor key={JSON.stringify(data.snapshot.geofence)} geofence={data.snapshot.geofence} location={data.location} fresh={view.fresh} busy={resource.busy}
      serverError={resource.actionError}
      onEdit={() => resource.clearActionError()}
      onInvalid={() => {
        resource.clearActionError()
        setFormError('')
        setNotice('')
      }}
      onSave={async (geofence) => {
        setFormError('')
        setNotice('')
        const outcome = await resource.run(
          (signal) => api.saveGeofence(id, geofence, signal),
          {
            apply: applyMonitoringSnapshot,
            formatError: (failure) => failure instanceof ApiError && failure.status === 400
              ? 'The geofence coordinates or shape were rejected by the server.'
              : errorText(failure),
          },
        )
        if (outcome !== 'failed') {
          setNotice(outcome === 'synced' ? 'Geofence saved.' : 'Geofence saved, but latest child details could not be refreshed.')
        }
      }} />}
    <nav className="status-row" aria-label="Child actions">
      {page !== 'tracking' && <Link to={path('/tracking')}>Track location</Link>}
      {page !== 'devices' && <Link to={path('/devices')}>Device and details</Link>}
      {page !== 'geofences' && <Link to={path('/geofences')}>Geofence</Link>}
      {page !== 'alerts' && <Link to={path('/alerts')}>Current alert</Link>}
    </nav>
  </section>
}
