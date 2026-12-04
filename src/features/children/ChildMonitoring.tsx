import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api, ApiError, errorText } from '../../shared/api/client'
import type { Coordinates, Geofence, GeofenceSnapshot } from '../../shared/api/types'
import { GeofenceEditor } from '../geofences/GeofenceEditor'
import { draftFromGeofence, draftPoints, parseDraft, pickDraftPoint, type GeofenceDraft } from '../geofences/geofenceDraft'
import { MonitoringControl } from '../geofences/MonitoringControl'
import { useGeofenceFeed } from '../geofences/useGeofenceFeed'
import { CoordinateMap, type DraftOverlay } from './CoordinateMap'
import {
  circleBoundary, fitPoints, frameViewport, geofenceBoundary, worldViewport, type CoordinateViewport,
} from './coordinateProjection'
import { formatTimestamp } from './formatTimestamp'
import { useLocationFeed } from './useLocationFeed'
import styles from './ChildProfilePage.module.css'

export const rejectedGeofence = 'The server rejected this geofence. Use a radius greater than 0 meters, or four distinct points '
  + 'that enclose an area without crossing or touching edges. Points at a pole and edges spanning 180° of longitude are not allowed.'

interface EditorState {
  key: string
  draft: GeofenceDraft
  dirty: boolean
}

const editorFor = (geofence: Geofence | null): EditorState =>
  ({ key: JSON.stringify(geofence), draft: draftFromGeofence(geofence), dirty: false })

function draftOverlay(draft: GeofenceDraft): DraftOverlay | null {
  const points = draftPoints(draft)
  const markers = points.flatMap((point, index) => point ? [{ point, label: draft.type === 'CIRCLE' ? 'C' : String(index + 1) }] : [])
  if (markers.length === 0) return null
  const parsed = parseDraft(draft).geofence
  if (parsed?.type === 'CIRCLE') return { area: circleBoundary(parsed.center, parsed.radiusMeters), closed: true, markers }
  return { area: draft.type === 'POLYGON' ? markers.map(({ point }) => point) : [], closed: Boolean(parsed), markers }
}

export function ChildMonitoring({ childId, paired, onUnavailable }: {
  childId: string
  paired: boolean
  onUnavailable: () => void
}) {
  const heading = useId()
  const [viewport, setViewport] = useState<CoordinateViewport | null>(null)
  const include = useCallback((points: Coordinates[]) => setViewport((current) => fitPoints(current, points) ?? current), [])
  const onPosition = useCallback((position: Coordinates) => include([position]), [include])
  const onSnapshot = useCallback((snapshot: GeofenceSnapshot) => {
    if (snapshot.geofence) include(geofenceBoundary(snapshot.geofence))
  }, [include])
  const locationFeed = useLocationFeed({ childId, enabled: paired, onUnavailable, onPosition })
  const geofenceFeed = useGeofenceFeed({ childId, onUnavailable, onSnapshot })
  const { snapshot } = geofenceFeed
  const saved = snapshot?.geofence ?? null

  const [editor, setEditor] = useState<EditorState>(() => editorFor(null))
  const [editorError, setEditorError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [monitoringError, setMonitoringError] = useState('')
  const [toggling, setToggling] = useState(false)
  const pending = useRef<AbortController | null>(null)

  const savedKey = JSON.stringify(saved)
  if (!editor.dirty && editor.key !== savedKey) setEditor(editorFor(saved))

  useEffect(() => () => {
    pending.current?.abort()
    pending.current = null
  }, [])

  const run = async (operation: (signal: AbortSignal) => Promise<GeofenceSnapshot>, onFailure: (failure: unknown) => void) => {
    if (pending.current) return null
    const controller = new AbortController()
    pending.current = controller
    try {
      const result = await operation(controller.signal)
      if (controller.signal.aborted) return null
      geofenceFeed.apply(result)
      return result
    } catch (failure) {
      if (controller.signal.aborted) return null
      if (failure instanceof ApiError && failure.status === 404) onUnavailable()
      else onFailure(failure)
      return null
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  const edit = (draft: GeofenceDraft) => {
    setEditor((current) => ({ ...current, draft, dirty: true }))
    setEditorError('')
    setNotice('')
  }

  const save = async () => {
    const parsed = parseDraft(editor.draft)
    setNotice('')
    if (!parsed.geofence) {
      setEditorError(parsed.error)
      return
    }
    setEditorError('')
    setSaving(true)
    const result = await run((signal) => api.saveGeofence(childId, parsed.geofence, signal), (failure) => {
      setEditorError(failure instanceof ApiError && failure.status === 400 ? rejectedGeofence : errorText(failure))
    })
    setSaving(false)
    if (!result) return
    setEditor(editorFor(result.geofence))
    setNotice('Geofence saved.')
  }

  const toggleMonitoring = async () => {
    if (!snapshot) return
    setMonitoringError('')
    setToggling(true)
    await run((signal) => api.setMonitoring(childId, !snapshot.monitoringEnabled, signal),
      (failure) => setMonitoringError(errorText(failure)))
    setToggling(false)
  }

  const overlay = editor.dirty ? draftOverlay(editor.draft) : null
  const savedArea = saved ? geofenceBoundary(saved) : null
  const { location, fresh } = locationFeed
  const result = snapshot?.monitoringEnabled
    ? geofenceFeed.failed || (snapshot.result !== 'UNKNOWN' && !fresh) ? 'UNKNOWN' : snapshot.result
    : null

  return <>
    <Card>
      <section aria-labelledby={heading}>
        <h2 id={heading}>Location map</h2>
        <CoordinateMap location={location} viewport={viewport} fresh={fresh} savedArea={savedArea} draft={overlay}
          disabled={!snapshot || saving} onPick={(point) => edit(pickDraftPoint(editor.draft, point))} />
        <div className={styles.actions}>
          <Button variant="secondary" disabled={!overlay}
            onClick={() => overlay && setViewport(frameViewport(overlay.area.length ? overlay.area : overlay.markers.map(({ point }) => point)))}>
            Fit draft
          </Button>
          <Button variant="secondary" disabled={!savedArea && !location}
            onClick={() => setViewport(frameViewport([...(savedArea ?? []), ...(location ? [location] : [])]))}>
            Fit saved area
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
      <MonitoringControl enabled={snapshot.monitoringEnabled} result={result} hasGeofence={Boolean(saved)}
        busy={toggling} failed={geofenceFeed.failed} error={monitoringError} onToggle={() => void toggleMonitoring()} />
      <GeofenceEditor saved={saved} draft={editor.draft} dirty={editor.dirty} busy={saving} error={editorError} notice={notice}
        onChange={edit} onSave={() => void save()} onDiscard={() => {
          setEditor(editorFor(saved))
          setEditorError('')
          setNotice('')
        }} />
    </>}
  </>
}
