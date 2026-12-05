import type { Coordinates, Geofence } from './api/types'

const radians = Math.PI / 180
const earthRadiusMeters = 6371008.8

export const wrapLongitude = (degrees: number) => ((degrees + 180) % 360 + 360) % 360 - 180

export function unwrap(points: Coordinates[]): Coordinates[] {
  const result: Coordinates[] = []
  points.forEach((point) => {
    const previous = result.at(-1)
    const turns = previous ? Math.round((previous.lon - point.lon) / 360) : 0
    result.push(turns ? { lat: point.lat, lon: point.lon + turns * 360 } : point)
  })
  return result
}

function destination(center: Coordinates, radiusMeters: number, bearing: number): Coordinates {
  const latitude = center.lat * radians
  const distance = radiusMeters / earthRadiusMeters
  const lat = Math.asin(Math.sin(latitude) * Math.cos(distance) + Math.cos(latitude) * Math.sin(distance) * Math.cos(bearing))
  const lon = center.lon * radians + Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(latitude),
    Math.cos(distance) - Math.sin(latitude) * Math.sin(lat))
  return { lat: lat / radians, lon: wrapLongitude(lon / radians) }
}

export const circleBoundary = (center: Coordinates, radiusMeters: number): Coordinates[] =>
  Array.from({ length: 72 }, (_, index) => destination(center, radiusMeters, index * 2 * Math.PI / 72))

export function distanceMeters(from: Coordinates, to: Coordinates) {
  const halfLat = (to.lat - from.lat) * radians / 2
  const halfLon = (to.lon - from.lon) * radians / 2
  const chord = Math.sin(halfLat) ** 2 + Math.cos(from.lat * radians) * Math.cos(to.lat * radians) * Math.sin(halfLon) ** 2
  return 2 * earthRadiusMeters * Math.asin(Math.min(1, Math.sqrt(chord)))
}

export const eastBearing = 90

export function bearingDegrees(center: Coordinates, point: Coordinates) {
  const deltaLon = (point.lon - center.lon) * radians
  const y = Math.sin(deltaLon) * Math.cos(point.lat * radians)
  const x = Math.cos(center.lat * radians) * Math.sin(point.lat * radians)
    - Math.sin(center.lat * radians) * Math.cos(point.lat * radians) * Math.cos(deltaLon)
  if (Math.hypot(x, y) < 1e-15) return eastBearing
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}

export const destinationPoint = (center: Coordinates, meters: number, bearing = eastBearing) =>
  destination(center, meters, bearing * radians)

export const geofenceBoundary = (geofence: Geofence) =>
  geofence.type === 'CIRCLE' ? circleBoundary(geofence.center, geofence.radiusMeters) : [...geofence.points]
