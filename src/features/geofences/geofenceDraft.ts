import type { Coordinates, Geofence } from '../../shared/api/types'
import { circleBoundary, distanceMeters, wrapLongitude } from '../../shared/geofenceGeometry.ts'

export type GeofenceShape = Geofence['type']

export interface CoordinateFields {
  lat: string
  lon: string
}

export interface DraftOverlay {
  area: Coordinates[]
  closed: boolean
  markers: Array<{ point: Coordinates; label: string }>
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

const defaultRadius = '100'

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

export function draftOverlay(draft: GeofenceDraft): DraftOverlay | null {
  const points = draft.type === 'CIRCLE' ? [parsePoint(draft.center)] : draft.points.map(parsePoint)
  const markers = points.flatMap((point, index) => point ? [{ point, label: draft.type === 'CIRCLE' ? 'C' : String(index + 1) }] : [])
  if (markers.length === 0) return null
  const parsed = parseDraft(draft).geofence
  if (parsed?.type === 'CIRCLE') return { area: circleBoundary(parsed.center, parsed.radiusMeters), closed: true, markers }
  return { area: draft.type === 'POLYGON' ? markers.map(({ point }) => point) : [], closed: Boolean(parsed), markers }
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

const roundedFields = (point: Coordinates) =>
  toFields({ lat: Number(point.lat.toFixed(6)), lon: Number(wrapLongitude(point.lon).toFixed(6)) })

const validRadius = (radius: string) => {
  const meters = parseNumber(radius)
  return Number.isFinite(meters) && meters > 0
}

export function pickDraftPoint(draft: GeofenceDraft, point: Coordinates): GeofenceDraft {
  const rounded = roundedFields(point)
  if (draft.type === 'CIRCLE') return { ...draft, center: rounded, radius: validRadius(draft.radius) ? draft.radius : defaultRadius }
  return {
    ...draft,
    points: draft.points.map((fields, index) => index === draft.vertex ? rounded : fields),
    vertex: (draft.vertex + 1) % 4,
  }
}

export const dragCircleCenter = (draft: GeofenceDraft, point: Coordinates): GeofenceDraft =>
  ({ ...draft, center: roundedFields(point) })

export function dragCircleEdge(draft: GeofenceDraft, point: Coordinates): GeofenceDraft {
  const center = parsePoint(draft.center)
  if (!center) return draft
  return { ...draft, radius: String(Math.max(1, Math.round(distanceMeters(center, point)))) }
}
