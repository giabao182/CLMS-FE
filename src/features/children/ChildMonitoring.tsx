import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api, ApiError } from '../../shared/api/client'
import type { ActiveAlert, Coordinates, Geofence, GeofenceSnapshot } from '../../shared/api/types'
import { fitPoints, frameViewport, geofenceBoundary, worldViewport, type CoordinateViewport } from '../../shared/coordinateProjection'
import { GeofenceEditor } from '../geofences/GeofenceEditor'
import { draftFromGeofence, draftOverlay, parseDraft, pickDraftPoint, type GeofenceDraft } from '../geofences/geofenceDraft'
import { monitoringFailureText, saveFailureText } from '../geofences/geofenceMessages'
import { MonitoringControl } from '../geofences/MonitoringControl'
import { monitoringView } from '../geofences/monitoringView'
import { useGeofenceFeed } from '../geofences/useGeofenceFeed'
import { CoordinateMap } from './CoordinateMap'
import { formatTimestamp } from './formatTimestamp'
import { useLocationFeed } from './useLocationFeed'
import styles from './ChildProfilePage.module.css'

interface EditorState {
  savedKey: string
  draft: GeofenceDraft
  dirty: boolean
}

const editorFor = (geofence: Geofence | null): EditorState =>
  ({ savedKey: JSON.stringify(geofence), draft: draftFromGeofence(geofence), dirty: false })

export function ChildMonitoring({ childId, paired, onUnavailable, onAlertChange }: {
  childId: string
  paired: boolean
  onUnavailable: () => void
  onAlertChange: (alert: ActiveAlert | null) => void
}) {
  const heading = useId()
  const [viewport, setViewport] = useState<CoordinateViewport | null>(null)
  const keepInView = useCallback((points: Coordinates[]) => setViewport((current) => fitPoints(current, points) ?? current), [])
  const onPosition = useCallback((position: Coordinates) => keepInView([position]), [keepInView])
  const onSnapshot = useCallback((snapshot: GeofenceSnapshot) => {
    if (snapshot.geofence) keepInView(geofenceBoundary(snapshot.geofence))
  }, [keepInView])
  const locationFeed = useLocationFeed({ childId, enabled: paired, onUnavailable, onPosition })
  const geofenceFeed = useGeofenceFeed({ childId, onUnavailable, onSnapshot })
  const { snapshot } = geofenceFeed
  const saved = snapshot?.geofence ?? null

  const [editor, setEditor] = useState<EditorState>(() => editorFor(null))
  const [editorError, setEditorError] = useState('')
  const [notice, setNotice] = useState('')
  const [monitoringError, setMonitoringError] = useState('')
  const [writing, setWriting] = useState(false)
  const pendingWrite = useRef<AbortController | null>(null)

  const savedKey = JSON.stringify(saved)
  if (!editor.dirty && editor.savedKey !== savedKey) setEditor(editorFor(saved))

  useEffect(() => () => {
    pendingWrite.current?.abort()
    pendingWrite.current = null
  }, [])

  const { location, fresh } = locationFeed
  const { result: displayedResult, alert } = monitoringView({ snapshot, refreshFailed: geofenceFeed.failed, fresh })
  useLayoutEffect(() => onAlertChange(alert), [alert, onAlertChange])
  useLayoutEffect(() => () => onAlertChange(null), [onAlertChange])

  const writeSnapshot = async (write: (signal: AbortSignal) => Promise<GeofenceSnapshot>, onFailure: (failure: unknown) => void) => {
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
    setEditor(editorFor(geofence))
    setEditorError('')
    setNotice('')
  }

  const edit = (draft: GeofenceDraft) => {
    setEditor((current) => ({ ...current, draft, dirty: true }))
    setEditorError('')
    setNotice('')
  }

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
    setNotice('Geofence saved.')
  }

  const toggleMonitoring = async () => {
    if (!snapshot) return
    setMonitoringError('')
    await writeSnapshot((signal) => api.setMonitoring(childId, !snapshot.monitoringEnabled, signal),
      (failure) => setMonitoringError(monitoringFailureText(failure)))
  }

  const overlay = editor.dirty ? draftOverlay(editor.draft) : null
  const savedArea = saved ? geofenceBoundary(saved) : null

  return <>
    <Card>
      <section aria-labelledby={heading}>
        <h2 id={heading}>Location map</h2>
        <CoordinateMap location={location} viewport={viewport} fresh={fresh} savedArea={savedArea} draft={overlay}
          disabled={!snapshot || writing} onPick={(point) => edit(pickDraftPoint(editor.draft, point))} />
        <div className={styles.actions}>
          <Button variant="secondary" disabled={!overlay}
            onClick={() => overlay && setViewport(frameViewport(overlay.area.length ? overlay.area : overlay.markers.map(({ point }) => point)))}>
            Fit draft
          </Button>
          <Button variant="secondary" disabled={!savedArea && !location}
            onClick={() => setViewport(frameViewport([...(savedArea ?? []), ...(location ? [location] : [])]))}>
            Fit location and geofence
          </Button>
          <Button variant="secondary" onClick={() => setViewport(worldViewport)}>Show world view</Button>
        </div>
        {locationFeed.failed && <p role="alert">Location could not be refreshed. Retrying…</p>}
        {location ? <div>
          <h3>{fresh ? 'Current location' : 'Last known location'}</h3>
          <p>{location.lat}, {location.lon}</p>
          <p>Updated <time dateTime={location.updatedAt}>{formatTimestamp(location.updatedAt)}</time></p>
        </div> : <>
          {!paired && <p>Pair a device to receive GPS updates.</p>}
          {paired && !locationFeed.report && !locationFeed.failed && <p role="status">Loading location…</p>}
          {paired && locationFeed.report?.locationStatus === 'UNAVAILABLE' && <p>No location has been received.</p>}
        </>}
      </section>
    </Card>
    {!snapshot && <Card>
      {geofenceFeed.failed ? <p role="alert">The geofence could not be loaded. Retrying…</p> : <p role="status">Loading geofence…</p>}
    </Card>}
    {snapshot && <>
      <MonitoringControl enabled={snapshot.monitoringEnabled} result={displayedResult} hasGeofence={Boolean(saved)}
        busy={writing} failed={geofenceFeed.failed} error={monitoringError} onToggle={() => void toggleMonitoring()} />
      <GeofenceEditor saved={saved} draft={editor.draft} dirty={editor.dirty} busy={writing} error={editorError} notice={notice}
        onChange={edit} onSave={() => void save()} onDiscard={() => resetEditor(saved)} />
    </>}
  </>
}
