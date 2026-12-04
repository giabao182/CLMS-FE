import { useId, type SubmitEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import type { Geofence } from '../../shared/api/types'
import type { CoordinateFields, GeofenceDraft, GeofenceShape } from './geofenceDraft'
import styles from '../children/ChildProfilePage.module.css'

function describe(geofence: Geofence) {
  if (geofence.type === 'CIRCLE') {
    return `Circle centered at ${geofence.center.lat}, ${geofence.center.lon} with a ${geofence.radiusMeters} m radius.`
  }
  return `Four-point geofence: ${geofence.points.map(({ lat, lon }) => `${lat}, ${lon}`).join(' → ')}.`
}

export function GeofenceEditor({ saved, draft, dirty, busy, error, notice, onChange, onSave, onDiscard }: {
  saved: Geofence | null
  draft: GeofenceDraft
  dirty: boolean
  busy: boolean
  error: string
  notice: string
  onChange: (draft: GeofenceDraft) => void
  onSave: () => void
  onDiscard: () => void
}) {
  const heading = useId()
  const shapeId = useId()
  const vertexId = useId()
  const updateFields = (fields: CoordinateFields, key: keyof CoordinateFields, value: string) => ({ ...fields, [key]: value })
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave()
  }

  return <Card>
    <section aria-labelledby={heading}>
      <h2 id={heading}>{saved ? 'Edit geofence' : 'Create geofence'}</h2>
      <p>{saved ? describe(saved) : 'No geofence saved.'}</p>
      <p className="muted">Saving replaces the saved geofence. Positions on the boundary count as inside.</p>
      <form className={styles.form} noValidate aria-busy={busy} onSubmit={submit}>
        <div className="field">
          <label htmlFor={shapeId}>Shape</label>
          <select id={shapeId} name="geofenceShape" className="input" value={draft.type} disabled={busy}
            onChange={(event) => onChange({ ...draft, type: event.target.value as GeofenceShape })}>
            <option value="CIRCLE">Circle</option>
            <option value="POLYGON">Four-point geofence</option>
          </select>
        </div>
        {draft.type === 'CIRCLE' ? <>
          <div className={styles.coordinateFields}>
            <Input label="Center latitude" name="centerLat" inputMode="decimal" value={draft.center.lat} disabled={busy}
              onChange={(event) => onChange({ ...draft, center: updateFields(draft.center, 'lat', event.target.value) })} />
            <Input label="Center longitude" name="centerLon" inputMode="decimal" value={draft.center.lon} disabled={busy}
              onChange={(event) => onChange({ ...draft, center: updateFields(draft.center, 'lon', event.target.value) })} />
          </div>
          <Input label="Radius (meters)" name="radiusMeters" inputMode="decimal" value={draft.radius} disabled={busy}
            onChange={(event) => onChange({ ...draft, radius: event.target.value })} />
        </> : <>
          <div className="field">
            <label htmlFor={vertexId}>Next map point sets</label>
            <select id={vertexId} name="mapVertex" className="input" value={draft.vertex} disabled={busy}
              onChange={(event) => onChange({ ...draft, vertex: Number(event.target.value) })}>
              {draft.points.map((_, index) => <option key={index} value={index}>Point {index + 1}</option>)}
            </select>
          </div>
          {draft.points.map((point, index) => <div className={styles.coordinateFields} key={index}>
            <Input label={`Point ${index + 1} latitude`} name={`point${index + 1}Lat`} inputMode="decimal" value={point.lat}
              disabled={busy} onChange={(event) => onChange({ ...draft, points: draft.points.map((fields, i) =>
                i === index ? updateFields(fields, 'lat', event.target.value) : fields) })} />
            <Input label={`Point ${index + 1} longitude`} name={`point${index + 1}Lon`} inputMode="decimal" value={point.lon}
              disabled={busy} onChange={(event) => onChange({ ...draft, points: draft.points.map((fields, i) =>
                i === index ? updateFields(fields, 'lon', event.target.value) : fields) })} />
          </div>)}
        </>}
        {error && <p role="alert" className="field-error">{error}</p>}
        <div className={styles.actions}>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save geofence'}</Button>
          <Button variant="secondary" disabled={busy || !dirty} onClick={onDiscard}>Discard changes</Button>
        </div>
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  </Card>
}
