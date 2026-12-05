import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Card } from '../../components/ui/Card'
import { api, ApiError } from '../../shared/api/client'
import type { ActiveAlert, Geofence, GeofenceSnapshot } from '../../shared/api/types'
import { geofenceBoundary } from '../../shared/geofenceGeometry'
import { GeofenceEditor } from '../geofences/GeofenceEditor'
import { draftFromGeofence, draftOverlay, parseDraft, pickDraftPoint, type GeofenceDraft } from '../geofences/geofenceDraft'
import { monitoringFailureText, saveFailureText } from '../geofences/geofenceMessages'
import { MonitoringControl } from '../geofences/MonitoringControl'
import { monitoringView } from '../geofences/monitoringView'
import { useGeofenceFeed } from '../geofences/useGeofenceFeed'
import { formatTimestamp } from './formatTimestamp'
import { StreetMap } from './StreetMap'
import { useLocationFeed } from './useLocationFeed'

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
  const locationFeed = useLocationFeed({ childId, enabled: paired, onUnavailable })
  const geofenceFeed = useGeofenceFeed({ childId, onUnavailable })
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

  return <>
    <Card>
      <section aria-labelledby={heading}>
        <h2 id={heading}>Location map</h2>
        <StreetMap location={location} fresh={fresh} savedArea={savedArea} draft={overlay}
          ready={Boolean(snapshot) && (!paired || Boolean(locationFeed.report) || locationFeed.failed)}
          disabled={!snapshot || writing} onPick={(point) => edit(pickDraftPoint(editor.draft, point))} />
        {locationFeed.failed && <p role="alert">Location could not be refreshed. Retrying…</p>}
        {location ? <div>
          <h3>{fresh ? 'Current location' : 'Last known location'}</h3>
          <p>{location.lat}, {location.lon}</p>
          <p>Updated <time dateTime={location.updatedAt}>{formatTimestamp(location.updatedAt)}</time></p>
        </div> : <>
          {!paired && <p>Pair a device to see your child's location.</p>}
          {paired && !locationFeed.report && !locationFeed.failed && <p role="status">Loading location…</p>}
          {paired && locationFeed.report?.locationStatus === 'UNAVAILABLE' && <p>No location has been received.</p>}
        </>}
      </section>
    </Card>
    {!snapshot && <Card>
      {geofenceFeed.failed ? <p role="alert">The allowed area could not be loaded. Retrying…</p> : <p role="status">Loading allowed area…</p>}
    </Card>}
    {snapshot && <>
      <MonitoringControl enabled={snapshot.monitoringEnabled} result={displayedResult} hasGeofence={Boolean(saved)}
        busy={writing} failed={geofenceFeed.failed} error={monitoringError} onToggle={() => void toggleMonitoring()} />
      <GeofenceEditor saved={saved} draft={editor.draft} dirty={editor.dirty} busy={writing} error={editorError} notice={notice}
        onChange={edit} onSave={() => void save()} onDiscard={() => resetEditor(saved)} />
    </>}
  </>
}
