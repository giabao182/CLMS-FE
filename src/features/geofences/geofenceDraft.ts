import type { Coordinates, Geofence } from '../../shared/api/types'

export type GeofenceShape = Geofence['type']

export interface CoordinateFields {
  lat: string
  lon: string
}

export interface GeofenceDraft {
  type: GeofenceShape
  center: CoordinateFields
  radius: string
  points: CoordinateFields[]
  vertex: number
}

export const circleError = 'Enter a center latitude from -90 to 90, a longitude from -180 to 180, and a radius greater than 0 meters.'
export const polygonError = 'Enter a latitude from -90 to 90 and a longitude from -180 to 180 for all four points.'

const toFields = (point?: Coordinates): CoordinateFields =>
  ({ lat: point ? String(point.lat) : '', lon: point ? String(point.lon) : '' })

const parseNumber = (value: string) => value.trim() ? Number(value) : Number.NaN

function parsePoint(fields: CoordinateFields): Coordinates | null {
  const lat = parseNumber(fields.lat)
  const lon = parseNumber(fields.lon)
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null
}

export function draftFromGeofence(geofence: Geofence | null): GeofenceDraft {
  return {
    type: geofence?.type ?? 'CIRCLE',
    center: toFields(geofence?.type === 'CIRCLE' ? geofence.center : undefined),
    radius: geofence?.type === 'CIRCLE' ? String(geofence.radiusMeters) : '',
    points: Array.from({ length: 4 }, (_, index) => toFields(geofence?.type === 'POLYGON' ? geofence.points[index] : undefined)),
    vertex: 0,
  }
}

export function draftPoints(draft: GeofenceDraft): Array<Coordinates | null> {
  return draft.type === 'CIRCLE' ? [parsePoint(draft.center)] : draft.points.map(parsePoint)
}

export function parseDraft(draft: GeofenceDraft): { geofence: Geofence; error?: undefined } | { geofence?: undefined; error: string } {
  if (draft.type === 'CIRCLE') {
    const center = parsePoint(draft.center)
    const radiusMeters = parseNumber(draft.radius)
    return center && Number.isFinite(radiusMeters) && radiusMeters > 0
      ? { geofence: { type: 'CIRCLE', center, radiusMeters } } : { error: circleError }
  }
  const [first, second, third, fourth] = draft.points.map(parsePoint)
  return first && second && third && fourth
    ? { geofence: { type: 'POLYGON', points: [first, second, third, fourth] } } : { error: polygonError }
}

export function pickDraftPoint(draft: GeofenceDraft, point: Coordinates): GeofenceDraft {
  const rounded = toFields({ lat: Number(point.lat.toFixed(6)), lon: Number(point.lon.toFixed(6)) })
  if (draft.type === 'CIRCLE') return { ...draft, center: rounded }
  return {
    ...draft,
    points: draft.points.map((fields, index) => index === draft.vertex ? rounded : fields),
    vertex: (draft.vertex + 1) % 4,
  }
}
