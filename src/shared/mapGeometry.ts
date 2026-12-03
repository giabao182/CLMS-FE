import type { Geofence, Point } from './api/types'

const radians = Math.PI / 180
export const wrapLongitude = (value: number) => ((value + 180) % 360 + 360) % 360 - 180

export function circlePoints(circle: Extract<Geofence, { type: 'CIRCLE' }>): Point[] {
  const latitude = circle.center.lat * radians
  const longitude = circle.center.lon * radians
  const distance = circle.radiusMeters / 6371008.8
  return Array.from({ length: 72 }, (_, index) => {
    const bearing = index * 2 * Math.PI / 72
    const lat = Math.asin(Math.sin(latitude) * Math.cos(distance) + Math.cos(latitude) * Math.sin(distance) * Math.cos(bearing))
    const lon = longitude + Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(latitude), Math.cos(distance) - Math.sin(latitude) * Math.sin(lat))
    return { lat: lat / radians, lon: wrapLongitude(lon / radians) }
  })
}

function unwrapBoundary(points: Point[]): Point[] {
  const result: Point[] = []
  for (const [index, point] of points.entries()) {
    const previous = result.at(-1)
    result.push(previous
      ? { lat: point.lat, lon: previous.lon + wrapLongitude(point.lon - points[index - 1].lon) }
      : point)
  }
  return result
}

export function mapProjection(points: Point[], boundaryPoints: Point[] = []) {
  const boundary = unwrapBoundary(boundaryPoints)
  const anchor = boundary.length
    ? (Math.min(...boundary.map((point) => point.lon)) + Math.max(...boundary.map((point) => point.lon))) / 2
    : points[0]?.lon ?? 0
  const xOf = (point: Point) => anchor + wrapLongitude(point.lon - anchor)
  const xs = [...points.map(xOf), ...boundary.map((point) => point.lon)]
  const ys = [...points.map((point) => point.lat), ...boundary.map((point) => point.lat)]
  if (xs.length === 0) {
    xs.push(-180, 180)
    ys.push(-90, 90)
  }
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2
  const factor = Math.max(0.001, Math.cos(centerY * radians))
  const scale = Math.max((Math.max(...xs) - Math.min(...xs)) * factor / 480, (Math.max(...ys) - Math.min(...ys)) / 240, .00001)
  const project = ({ lat, lon }: Point) => ({
    x: 320 + (lon - centerX) * factor / scale,
    y: 180 - (lat - centerY) / scale,
  })
  return {
    project: (point: Point) => project({ lat: point.lat, lon: xOf(point) }),
    boundary: boundary.map(project),
    unproject: ({ x, y }: { x: number; y: number }): Point => ({ lat: Math.max(-90, Math.min(90, centerY - (y - 180) * scale)), lon: wrapLongitude(centerX + (x - 320) * scale / factor) }),
  }
}
