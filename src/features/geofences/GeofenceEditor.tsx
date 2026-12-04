import { useState, type SubmitEvent } from 'react'
import type { Geofence, Point, Position } from '../../shared/api/types'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { CoordinateMap } from '../../components/CoordinateMap'
import styles from './GeofenceEditor.module.css'

type Fields = { lat: string; lon: string }
const toFields = (point?: Point): Fields => ({ lat: point ? String(point.lat) : '', lon: point ? String(point.lon) : '' })

function parsePoint(fields: Fields): Point | null {
  if (!fields.lat.trim() || !fields.lon.trim()) return null
  const lat = Number(fields.lat)
  const lon = Number(fields.lon)
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null
}

export function GeofenceEditor({ geofence, location, fresh, busy, serverError, onEdit, onInvalid, onSave }: {
  geofence: Geofence | null
  location: Position | null
  fresh: boolean
  busy: boolean
  serverError?: string
  onEdit?: () => void
  onInvalid?: () => void
  onSave: (geofence: Geofence) => Promise<void>
}) {
  const [type, setType] = useState<'CIRCLE' | 'POLYGON'>(geofence?.type ?? 'CIRCLE')
  const [center, setCenter] = useState(() => toFields(geofence?.type === 'CIRCLE' ? geofence.center : location ?? undefined))
  const [radius, setRadius] = useState(geofence?.type === 'CIRCLE' ? String(geofence.radiusMeters) : '')
  const [points, setPoints] = useState<Fields[]>(() => Array.from({ length: 4 }, (_, index) => toFields(geofence?.type === 'POLYGON' ? geofence.points[index] : undefined)))
  const [vertex, setVertex] = useState(0)
  const [error, setError] = useState('')
  const coordinate = parsePoint(center)
  const parsedPoints = points.map(parsePoint)
  const radiusNumber = Number(radius)
  let draft: Geofence | null = null
  if (type === 'CIRCLE' && coordinate && radius.trim() && Number.isFinite(radiusNumber) && radiusNumber > 0) {
    draft = { type, center: coordinate, radiusMeters: radiusNumber }
  }
  const [first, second, third, fourth] = parsedPoints
  if (type === 'POLYGON' && first && second && third && fourth) {
    draft = { type, points: [first, second, third, fourth] }
  }
  const clearErrors = () => {
    if (error) setError('')
    onEdit?.()
  }
  const updatePoint = (index: number, field: keyof Fields, value: string) => {
    clearErrors()
    setPoints((current) => current.map((point, i) => i === index ? { ...point, [field]: value } : point))
  }
  const pick = (point: Point) => {
    clearErrors()
    const rounded = { lat: Number(point.lat.toFixed(6)), lon: Number(point.lon.toFixed(6)) }
    if (type === 'CIRCLE') setCenter(toFields(rounded))
    else {
      setPoints((current) => current.map((old, index) => index === vertex ? toFields(rounded) : old))
      setVertex((vertex + 1) % 4)
    }
  }
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft) {
      onInvalid?.()
      setError(type === 'CIRCLE' ? 'Enter valid coordinates and a finite radius greater than zero.' : 'Enter valid coordinates for all four points in perimeter order.')
      return
    }
    setError('')
    await onSave(draft)
  }
  return <Card>
    <h2>{geofence ? 'Edit geofence' : 'Create geofence'}</h2>
    <p className="muted">Saving replaces the saved area. The server evaluates active monitoring against the new boundary.</p>
    <form noValidate onSubmit={submit} className="integration-form">
      <fieldset disabled={busy} className={styles.fields}>
        <legend>Area definition</legend>
        <label htmlFor="shape">Shape</label>
        <select id="shape" className="input" value={type} onChange={(event) => { setType(event.target.value as 'CIRCLE' | 'POLYGON'); clearErrors() }}><option value="CIRCLE">Circle</option><option value="POLYGON">Four-point polygon</option></select>
        <CoordinateMap
          location={location}
          fresh={fresh}
          geofence={geofence}
          draftCircle={draft?.type === 'CIRCLE' ? draft : undefined}
          draftPoints={type === 'POLYGON' ? parsedPoints : (!draft && coordinate ? [coordinate] : [])}
          showDraftPath={type === 'POLYGON'}
          disabled={busy}
          onPick={pick}
        />
        {type === 'CIRCLE' ? <>
          <div className={styles.coordinates}><Input label="Center latitude" type="number" step="any" min={-90} max={90} value={center.lat} onChange={(event) => { clearErrors(); setCenter({ ...center, lat: event.target.value }) }} required />
            <Input label="Center longitude" type="number" step="any" min={-180} max={180} value={center.lon} onChange={(event) => { clearErrors(); setCenter({ ...center, lon: event.target.value }) }} required /></div>
          <Input label="Radius (meters)" type="number" step="any" value={radius} onChange={(event) => { clearErrors(); setRadius(event.target.value) }} required />
        </> : <>
          <label htmlFor="map-vertex">Next map click sets</label><select id="map-vertex" className="input" value={vertex} onChange={(event) => setVertex(Number(event.target.value))}>{points.map((_, i) => <option key={i} value={i}>Point {i + 1}</option>)}</select>
          {points.map((point, index) => <div className={styles.coordinates} key={index}>
            <Input label={`Point ${index + 1} latitude`} type="number" step="any" min={-90} max={90} value={point.lat} onChange={(event) => updatePoint(index, 'lat', event.target.value)} required />
            <Input label={`Point ${index + 1} longitude`} type="number" step="any" min={-180} max={180} value={point.lon} onChange={(event) => updatePoint(index, 'lon', event.target.value)} required />
          </div>)}
        </>}
      </fieldset>
      {(error || serverError) && <p role="alert" className="field-error">{error || serverError}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save geofence'}</Button>
    </form>
  </Card>
}
