import { useId, type SubmitEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import type { Geofence } from '../../shared/api/types'
import type { CoordinateFields, GeofenceDraft, GeofenceShape } from './geofenceDraft'
import styles from './Geofence.module.css'

function describe(geofence: Geofence) {
  if (geofence.type === 'CIRCLE') {
    return `Circle centered at ${geofence.center.lat}, ${geofence.center.lon} with a ${geofence.radiusMeters} m radius.`
  }
  return `Four-point area: ${geofence.points.map(({ lat, lon }) => `${lat}, ${lon}`).join(' → ')}.`
}

function CoordinateInputs({ label, name, fields, disabled, onChange }: {
  label: string
  name: string
  fields: CoordinateFields
  disabled: boolean
  onChange: (fields: CoordinateFields) => void
}) {
  return <div className={styles.coordinateFields}>
    <Input label={`${label} latitude`} name={`${name}Lat`} inputMode="decimal" value={fields.lat} disabled={disabled}
      onChange={(event) => onChange({ ...fields, lat: event.target.value })} />
    <Input label={`${label} longitude`} name={`${name}Lon`} inputMode="decimal" value={fields.lon} disabled={disabled}
      onChange={(event) => onChange({ ...fields, lon: event.target.value })} />
  </div>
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
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave()
  }

  return <Card>
    <section aria-labelledby={heading}>
      <h2 id={heading}>{saved ? 'Edit allowed area' : 'Create allowed area'}</h2>
      <p>{saved ? describe(saved) : 'No allowed area saved.'}</p>
      <p className="muted">Saving replaces the saved allowed area. Positions on the boundary count as inside.</p>
      <form className={styles.form} noValidate aria-busy={busy} onSubmit={submit}>
        <div className="field">
          <label htmlFor={shapeId}>Shape</label>
          <select id={shapeId} name="geofenceShape" className="input" value={draft.type} disabled={busy}
            onChange={(event) => onChange({ ...draft, type: event.target.value as GeofenceShape })}>
            <option value="CIRCLE">Circle</option>
            <option value="POLYGON">Four-point area</option>
          </select>
        </div>
        {draft.type === 'CIRCLE' ? <>
          <CoordinateInputs label="Center" name="center" fields={draft.center} disabled={busy}
            onChange={(center) => onChange({ ...draft, center })} />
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
          {draft.points.map((point, index) => <CoordinateInputs key={index} label={`Point ${index + 1}`}
            name={`point${index + 1}`} fields={point} disabled={busy}
            onChange={(fields) => onChange({ ...draft, points: draft.points.map((old, i) => i === index ? fields : old) })} />)}
        </>}
        {error && <p role="alert" className="field-error">{error}</p>}
        <div className={styles.actions}>
          <Button type="submit" disabled={busy}>Save allowed area</Button>
          <Button variant="secondary" disabled={busy || !dirty} onClick={onDiscard}>Discard changes</Button>
        </div>
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  </Card>
}
