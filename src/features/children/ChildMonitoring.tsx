import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Card } from '../../components/ui/Card'
import { Notice } from '../../components/ui/Notice'
import { api, ApiError } from '../../shared/api/client'
import type { ActiveAlert, Coordinates, Expiring, Geofence, GeofenceSnapshot, MonitoringWarning } from '../../shared/api/types'
import { geofenceBoundary } from '../../shared/geofenceGeometry'
import { DeliveryStatusLine } from '../alerts/DeliveryStatusLine'
import { GeofenceEditor } from '../geofences/GeofenceEditor'
import { draftFromGeofence, draftOverlay, dragCircleCenter, dragCircleEdge, parseDraft, pickDraftPoint, type GeofenceDraft } from '../geofences/geofenceDraft'
import { monitoringFailureText, saveFailureText } from '../geofences/geofenceMessages'
import { MonitoringControl } from '../geofences/MonitoringControl'
import { monitoringView } from '../geofences/monitoringView'
import { useGeofenceFeed } from '../geofences/useGeofenceFeed'
import { formatTimestamp } from '../../shared/formatTimestamp'
import { StreetMap } from './StreetMap'
import styles from './ChildProfilePage.module.css'
import { useLocationFeed } from './useLocationFeed'

interface EditorState {
  savedKey: string
  draft: GeofenceDraft
  dirty: boolean
  revision: number
}

const editorFor = (geofence: Geofence | null, revision = 0): EditorState =>
  ({ savedKey: JSON.stringify(geofence), draft: draftFromGeofence(geofence), dirty: false, revision })

function MonitoringWarningNotice({ warning, childName }: { warning: MonitoringWarning; childName: string }) {
  return <Notice tone="warning" role="alert" aria-label="Location updates stopped" title="Location updates stopped">
    <p>
      {warning.lastUpdatedAt
        ? <>Last update <time dateTime={warning.lastUpdatedAt}>{formatTimestamp(warning.lastUpdatedAt)}</time>.</>
        : 'No location has been received.'} CLMS cannot tell where {childName} is now.
    </p>
    <p className="muted">Warning started <time dateTime={warning.startedAt}>{formatTimestamp(warning.startedAt)}</time></p>
    <DeliveryStatusLine delivery={warning.delivery} />
  </Notice>
}

export function ChildMonitoring({ childId, childName, pairedAt, setup, onUnavailable, onAlertChange }: {
  childId: string
  childName: string
  pairedAt: string | null
  setup: ReactNode
  onUnavailable: () => void
  onAlertChange: (alert: ActiveAlert | null) => void
}) {
  const statusHeading = useId()
  const mapHeading = useId()
  const setupHeading = useId()
  const paired = pairedAt !== null
  const locationFeed = useLocationFeed({ childId, pairedAt, onUnavailable })
  const geofenceFeed = useGeofenceFeed({ childId, pairedAt, onUnavailable })
  const { snapshot } = geofenceFeed
  const saved = snapshot?.geofence ?? null

  const [editor, setEditor] = useState<EditorState>(() => editorFor(null))
  const [editorError, setEditorError] = useState('')
  const [notice, setNotice] = useState('')
  const [monitoringError, setMonitoringError] = useState('')
  const [writing, setWriting] = useState(false)
  const pendingWrite = useRef<AbortController | null>(null)

  const savedKey = JSON.stringify(saved)
  if (!editor.dirty && editor.savedKey !== savedKey) setEditor(editorFor(saved, editor.revision + 1))

  useEffect(() => () => {
    pendingWrite.current?.abort()
    pendingWrite.current = null
  }, [])

  const { location, fresh } = locationFeed
  const { result: displayedResult, alert, warning } = monitoringView({
    snapshot, refreshFailed: geofenceFeed.failed || !geofenceFeed.current, fresh, resultFresh: geofenceFeed.resultFresh,
  })
  useLayoutEffect(() => onAlertChange(alert), [alert, onAlertChange])
  useLayoutEffect(() => () => onAlertChange(null), [onAlertChange])

  const writeSnapshot = async (write: (signal: AbortSignal) => Promise<Expiring<GeofenceSnapshot>>, onFailure: (failure: unknown) => void) => {
    if (pendingWrite.current) return null
    const controller = new AbortController()
    pendingWrite.current = controller
    setWriting(true)
    try {
      const written = await write(controller.signal)
      if (controller.signal.aborted) return null
      geofenceFeed.applyWrite(written)
      return written
    } catch (failure) {
      if (controller.signal.aborted) return null
      if (failure instanceof ApiError && failure.status === 404) onUnavailable()
      else onFailure(failure)
      return null
    } finally {
      if (pendingWrite.current === controller) {
        pendingWrite.current = null
        setWriting(false)
      }
    }
  }

  const resetEditor = (geofence: Geofence | null) => {
    setEditor((current) => editorFor(geofence, current.revision + 1))
    setEditorError('')
    setNotice('')
  }

  const editWith = (change: (draft: GeofenceDraft) => GeofenceDraft) => {
    setEditor((current) => ({ ...current, draft: change(current.draft), dirty: true }))
    setEditorError('')
    setNotice('')
  }
  const edit = (draft: GeofenceDraft) => editWith(() => draft)

  const save = async () => {
    const parsed = parseDraft(editor.draft)
    if (!parsed.geofence) {
      setNotice('')
      setEditorError(parsed.error)
      return
    }
    const written = await writeSnapshot((signal) => api.saveGeofence(childId, parsed.geofence, signal),
      (failure) => setEditorError(saveFailureText(failure)))
    if (!written) return
    resetEditor(written.geofence)
    setNotice('Allowed area saved.')
  }

  const toggleMonitoring = async () => {
    if (!snapshot) return
    setMonitoringError('')
    await writeSnapshot((signal) => api.setMonitoring(childId, !snapshot.monitoringEnabled, signal),
      (failure) => setMonitoringError(monitoringFailureText(failure)))
  }

  const overlay = editor.dirty ? draftOverlay(editor.draft) : null
  const savedArea = saved ? geofenceBoundary(saved) : null
  const parsedCircle = editor.draft.type === 'CIRCLE' ? parseDraft(editor.draft).geofence : undefined
  const circle = parsedCircle?.type === 'CIRCLE' ? {
    center: parsedCircle.center,
    radiusMeters: parsedCircle.radiusMeters,
    revision: editor.revision,
    onMoveCenter: (point: Coordinates) => editWith((draft) => dragCircleCenter(draft, point)),
    onMoveEdge: (point: Coordinates) => editWith((draft) => dragCircleEdge(draft, point)),
  } : null

  const locationDetails = <>
    {locationFeed.failed && <Notice tone="warning" role="alert">Location could not be refreshed. Retrying…</Notice>}
    {location ? <div className={styles.location}>
      <h3>{fresh ? 'Current location' : 'Last known location'}</h3>
      <p>{location.lat}, {location.lon}</p>
      <p className="muted">Updated <time dateTime={location.updatedAt}>{formatTimestamp(location.updatedAt)}</time></p>
    </div> : <>
      {!paired && <p>Pair a device to see your child's location.</p>}
      {paired && !locationFeed.report && !locationFeed.failed && <p role="status">Loading location…</p>}
      {paired && locationFeed.report?.locationStatus === 'UNAVAILABLE' && <p>No location has been received.</p>}
    </>}
  </>

  return <div className={styles.layout}>
    <Card className={styles.status}>
      <section aria-labelledby={statusHeading} className={styles.region}>
        <h2 id={statusHeading}>Status</h2>
        {warning && <MonitoringWarningNotice warning={warning} childName={childName} />}
        {snapshot ? <MonitoringControl enabled={snapshot.monitoringEnabled} result={displayedResult} hasGeofence={Boolean(saved)}
          busy={writing} failed={geofenceFeed.failed} error={monitoringError} onToggle={() => void toggleMonitoring()}>
          {locationDetails}
        </MonitoringControl> : <>
          {geofenceFeed.failed ? <Notice tone="warning" role="alert">The allowed area could not be loaded. Retrying…</Notice>
            : <p role="status">Loading allowed area…</p>}
          {locationDetails}
        </>}
      </section>
    </Card>
    <Card className={styles.map}>
      <section aria-labelledby={mapHeading} className={styles.region}>
        <h2 id={mapHeading}>Location map</h2>
        <StreetMap location={location} fresh={fresh} savedArea={savedArea} draft={overlay} circle={circle}
          ready={Boolean(snapshot) && (!paired || Boolean(locationFeed.report) || locationFeed.failed)}
          disabled={!snapshot || writing} onPick={(point) => editWith((draft) => pickDraftPoint(draft, point))} />
      </section>
    </Card>
    <section aria-labelledby={setupHeading} className={styles.setup}>
      <h2 id={setupHeading}>Set up</h2>
      {snapshot && <GeofenceEditor saved={saved} draft={editor.draft} dirty={editor.dirty} busy={writing} error={editorError} notice={notice}
        onChange={edit} onSave={() => void save()} onDiscard={() => resetEditor(saved)} />}
      {setup}
    </section>
  </div>
}
