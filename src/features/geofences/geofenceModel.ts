import type { Coordinates, Geofence } from '../../shared/domain/types'

// Frontend form parsing and basic geometric sanity checks for S06.
// Backend validation, radius limits, and saving authorization are not implemented.

export type GeofenceShape = Geofence['shape']

export interface VertexDraft {
  latitude: string
  longitude: string
}

export interface GeofenceFormDraft {
  name: string
  shape: GeofenceShape
  centerLat: string
  centerLon: string
  radiusMeters: string
  vertices: [VertexDraft, VertexDraft, VertexDraft, VertexDraft]
}

export function createBlankDraft(shape: GeofenceShape = 'CIRCLE'): GeofenceFormDraft {
  return {
    name: '',
    shape,
    centerLat: '10.7769',
    centerLon: '106.7009',
    radiusMeters: '150',
    vertices: [
      { latitude: '10.775', longitude: '106.699' },
      { latitude: '10.775', longitude: '106.702' },
      { latitude: '10.778', longitude: '106.702' },
      { latitude: '10.778', longitude: '106.699' },
    ],
  }
}

export function draftFromGeofence(zone: Geofence): GeofenceFormDraft {
  if (zone.shape === 'CIRCLE') {
    return {
      ...createBlankDraft('CIRCLE'),
      name: zone.name,
      shape: 'CIRCLE',
      centerLat: String(zone.center.latitude),
      centerLon: String(zone.center.longitude),
      radiusMeters: String(zone.radiusMeters),
    }
  }
  return {
    ...createBlankDraft('QUADRILATERAL'),
    name: zone.name,
    shape: 'QUADRILATERAL',
    vertices: [
      { latitude: String(zone.vertices[0].latitude), longitude: String(zone.vertices[0].longitude) },
      { latitude: String(zone.vertices[1].latitude), longitude: String(zone.vertices[1].longitude) },
      { latitude: String(zone.vertices[2].latitude), longitude: String(zone.vertices[2].longitude) },
      { latitude: String(zone.vertices[3].latitude), longitude: String(zone.vertices[3].longitude) },
    ],
  }
}

function parseCoordinate(raw: string, min: number, max: number, label: string): number | string {
  const trimmed = raw.trim()
  if (!trimmed) return `Enter ${label}.`
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return `${label} must be between ${min} and ${max}.`
  }
  return parsed
}

function orientation(a: Coordinates, b: Coordinates, c: Coordinates): number {
  const val =
    (b.longitude - a.longitude) * (c.latitude - b.latitude) -
    (b.latitude - a.latitude) * (c.longitude - b.longitude)
  if (Math.abs(val) < 1e-12) return 0
  return val > 0 ? 1 : 2
}

function onSegment(a: Coordinates, b: Coordinates, c: Coordinates): boolean {
  return (
    b.longitude <= Math.max(a.longitude, c.longitude) &&
    b.longitude >= Math.min(a.longitude, c.longitude) &&
    b.latitude <= Math.max(a.latitude, c.latitude) &&
    b.latitude >= Math.min(a.latitude, c.latitude)
  )
}

function segmentsIntersect(a1: Coordinates, a2: Coordinates, b1: Coordinates, b2: Coordinates): boolean {
  const o1 = orientation(a1, a2, b1)
  const o2 = orientation(a1, a2, b2)
  const o3 = orientation(b1, b2, a1)
  const o4 = orientation(b1, b2, a2)
  if (o1 !== o2 && o3 !== o4) return true
  if (o1 === 0 && onSegment(a1, b1, a2)) return true
  if (o2 === 0 && onSegment(a1, b2, a2)) return true
  if (o3 === 0 && onSegment(b1, a1, b2)) return true
  if (o4 === 0 && onSegment(b1, a2, b2)) return true
  return false
}

function shoelaceArea(pts: readonly Coordinates[]): number {
  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    const next = pts[(i + 1) % pts.length]
    sum += pts[i].longitude * next.latitude - next.longitude * pts[i].latitude
  }
  return Math.abs(sum) / 2
}

export interface GeofenceValidationErrors {
  name?: string
  centerLat?: string
  centerLon?: string
  radiusMeters?: string
  vertices?: Array<{ latitude?: string; longitude?: string }>
  geometry?: string
}

export function validateAndBuildGeofence(
  id: string,
  draft: GeofenceFormDraft,
): { geofence?: Geofence; errors: GeofenceValidationErrors } {
  const result = validateGeometryOnly(id, draft)
  const name = draft.name.trim()
  if (!name) {
    return { errors: { ...result.errors, name: 'Enter a geofence name.' } }
  }
  return result
}

/** Builds a geofence for live schematic preview even before the user types a name. */
export function buildPreviewGeofence(id: string, draft: GeofenceFormDraft): Geofence | undefined {
  return validateGeometryOnly(id, draft).geofence
}

function validateGeometryOnly(
  id: string,
  draft: GeofenceFormDraft,
): { geofence?: Geofence; errors: GeofenceValidationErrors } {
  const errors: GeofenceValidationErrors = {}
  const name = draft.name.trim() || 'Preview zone'

  if (draft.shape === 'CIRCLE') {
    const lat = parseCoordinate(draft.centerLat, -90, 90, 'Center latitude')
    const lon = parseCoordinate(draft.centerLon, -180, 180, 'Center longitude')
    if (typeof lat === 'string') errors.centerLat = lat
    if (typeof lon === 'string') errors.centerLon = lon

    const radiusRaw = draft.radiusMeters.trim()
    const radius = Number(radiusRaw)
    if (!radiusRaw) {
      errors.radiusMeters = 'Enter a radius in meters.'
    } else if (!Number.isFinite(radius) || radius <= 0) {
      errors.radiusMeters = 'Radius must be greater than 0 meters.'
    }

    if (Object.keys(errors).length > 0 || typeof lat !== 'number' || typeof lon !== 'number') {
      return { errors }
    }

    return {
      errors: {},
      geofence: {
        id,
        name,
        shape: 'CIRCLE',
        center: { latitude: lat, longitude: lon },
        radiusMeters: radius,
      },
    }
  }

  const parsedVertices: Coordinates[] = []
  const vertexErrors: Array<{ latitude?: string; longitude?: string }> = []
  let hasVertexError = false

  for (const vertex of draft.vertices) {
    const lat = parseCoordinate(vertex.latitude, -90, 90, 'Latitude')
    const lon = parseCoordinate(vertex.longitude, -180, 180, 'Longitude')
    const itemErr: { latitude?: string; longitude?: string } = {}
    if (typeof lat === 'string') {
      itemErr.latitude = lat
      hasVertexError = true
    }
    if (typeof lon === 'string') {
      itemErr.longitude = lon
      hasVertexError = true
    }
    vertexErrors.push(itemErr)
    if (typeof lat === 'number' && typeof lon === 'number') {
      parsedVertices.push({ latitude: lat, longitude: lon })
    }
  }

  if (hasVertexError) errors.vertices = vertexErrors

  if (!hasVertexError && parsedVertices.length === 4) {
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const dLat = parsedVertices[i].latitude - parsedVertices[j].latitude
        const dLon = parsedVertices[i].longitude - parsedVertices[j].longitude
        if (dLat * dLat + dLon * dLon < 1e-12) {
          errors.geometry = 'All four vertices must be distinct points.'
          break
        }
      }
      if (errors.geometry) break
    }

    if (!errors.geometry) {
      const [v0, v1, v2, v3] = parsedVertices
      if (segmentsIntersect(v0, v1, v2, v3) || segmentsIntersect(v1, v2, v3, v0)) {
        errors.geometry =
          'Edges intersect. Enter the four vertices in perimeter order around the area.'
      } else if (shoelaceArea(parsedVertices) < 1e-10) {
        errors.geometry = 'Vertices must enclose a non-zero area.'
      }
    }
  }

  if (errors.vertices || errors.geometry || parsedVertices.length !== 4) {
    return { errors }
  }

  return {
    errors: {},
    geofence: {
      id,
      name,
      shape: 'QUADRILATERAL',
      vertices: [parsedVertices[0], parsedVertices[1], parsedVertices[2], parsedVertices[3]],
    },
  }
}

export const PREVIEW_W = 360
export const PREVIEW_H = 220

export function projectZonePreview(zone: Geofence): {
  kind: 'CIRCLE'
  cx: number
  cy: number
  r: number
} | {
  kind: 'QUADRILATERAL'
  points: Array<{ x: number; y: number; label: string }>
} {
  if (zone.shape === 'CIRCLE') {
    return {
      kind: 'CIRCLE',
      cx: PREVIEW_W / 2,
      cy: PREVIEW_H / 2,
      r: 68,
    }
  }

  const lats = zone.vertices.map((v) => v.latitude)
  const lons = zone.vertices.map((v) => v.longitude)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLon = Math.min(...lons)
  const maxLon = Math.max(...lons)
  const centerLat = (minLat + maxLat) / 2
  const cosLat = Math.max(0.1, Math.cos((centerLat * Math.PI) / 180))
  const spanLat = Math.max(0.0005, maxLat - minLat)
  const spanLon = Math.max(0.0005, maxLon - minLon) * cosLat
  const scale = Math.min((PREVIEW_W - 88) / spanLon, (PREVIEW_H - 68) / spanLat)
  const centerLon = (minLon + maxLon) / 2

  return {
    kind: 'QUADRILATERAL',
    points: zone.vertices.map((v, idx) => ({
      x: PREVIEW_W / 2 + (v.longitude - centerLon) * cosLat * scale,
      y: PREVIEW_H / 2 - (v.latitude - centerLat) * scale,
      label: `V${idx + 1}`,
    })),
  }
}
