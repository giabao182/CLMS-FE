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

export function circleBoundary(center: Coordinates, radiusMeters: number): Coordinates[] {
  const latitude = center.lat * radians
  const longitude = center.lon * radians
  const distance = radiusMeters / earthRadiusMeters
  return Array.from({ length: 72 }, (_, index) => {
    const bearing = index * 2 * Math.PI / 72
    const lat = Math.asin(Math.sin(latitude) * Math.cos(distance) + Math.cos(latitude) * Math.sin(distance) * Math.cos(bearing))
    const lon = longitude + Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(latitude),
      Math.cos(distance) - Math.sin(latitude) * Math.sin(lat))
    return { lat: lat / radians, lon: wrapLongitude(lon / radians) }
  })
}

export const geofenceBoundary = (geofence: Geofence) =>
  geofence.type === 'CIRCLE' ? circleBoundary(geofence.center, geofence.radiusMeters) : [...geofence.points]
