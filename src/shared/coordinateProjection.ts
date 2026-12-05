import type { Coordinates } from './api/types'
import { unwrap, wrapLongitude } from './geofenceGeometry.ts'

export { circleBoundary, geofenceBoundary, wrapLongitude } from './geofenceGeometry.ts'

export const mapWidth = 640
export const mapHeight = 360

export interface CoordinateViewport {
  center: Coordinates
  degreesPerPixel: number
}

export interface MapPoint {
  x: number
  y: number
}

const radians = Math.PI / 180
const minimumScale = 0.00001
const halfWidth = mapWidth / 2 - 60
const halfHeight = mapHeight / 2 - 54

export const worldViewport: CoordinateViewport = { center: { lat: 0, lon: 0 }, degreesPerPixel: 0.5625 }

const longitudeFactor = (latitude: number) => Math.max(0.001, Math.cos(latitude * radians))

export function frameViewport(points: Coordinates[]): CoordinateViewport | null {
  if (points.length === 0) return null
  const unwrapped = unwrap(points)
  const longitudes = unwrapped.map(({ lon }) => lon)
  const latitudes = unwrapped.map(({ lat }) => lat)
  const center = {
    lat: (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
    lon: wrapLongitude((Math.min(...longitudes) + Math.max(...longitudes)) / 2),
  }
  const width = (Math.max(...longitudes) - Math.min(...longitudes)) / 2 * longitudeFactor(center.lat)
  const height = (Math.max(...latitudes) - Math.min(...latitudes)) / 2
  return { center, degreesPerPixel: Math.max(minimumScale, width / halfWidth, height / halfHeight) }
}

export function fitPoints(viewport: CoordinateViewport | null, points: Coordinates[]): CoordinateViewport | null {
  if (!viewport) return frameViewport(points)
  const { center, degreesPerPixel } = viewport
  const requiredScale = Math.max(degreesPerPixel, ...points.map((position) => Math.max(
    Math.abs(wrapLongitude(position.lon - center.lon)) * longitudeFactor(center.lat) / halfWidth,
    Math.abs(position.lat - center.lat) / halfHeight,
  )))
  if (requiredScale <= degreesPerPixel) return viewport
  return { center, degreesPerPixel: degreesPerPixel * 2 ** Math.ceil(Math.log2(requiredScale / degreesPerPixel)) }
}

export function coordinateProjection(viewport: CoordinateViewport | null) {
  const center = viewport?.center ?? { lat: 0, lon: 0 }
  const latPerPixel = viewport?.degreesPerPixel ?? 180 / mapHeight
  const lonPerPixel = viewport ? viewport.degreesPerPixel / longitudeFactor(center.lat) : 360 / mapWidth
  const project = ({ lat, lon }: Coordinates): MapPoint => ({
    x: mapWidth / 2 + wrapLongitude(lon - center.lon) / lonPerPixel,
    y: mapHeight / 2 - (lat - center.lat) / latPerPixel,
  })
  return {
    project,
    projectPath: (points: Coordinates[]): MapPoint[] => {
      if (points.length === 0) return []
      const [first, ...rest] = unwrap(points)
      const start = project(first)
      return [start, ...rest.map(({ lat, lon }) => ({
        x: start.x + (lon - first.lon) / lonPerPixel,
        y: mapHeight / 2 - (lat - center.lat) / latPerPixel,
      }))]
    },
    unproject: ({ x, y }: MapPoint): Coordinates => ({
      lat: Math.max(-90, Math.min(90, center.lat - (y - mapHeight / 2) * latPerPixel)),
      lon: wrapLongitude(center.lon + (x - mapWidth / 2) * lonPerPixel),
    }),
    longitudeAt: (x: number) => wrapLongitude(center.lon + (x - mapWidth / 2) * lonPerPixel),
    latitudeAt: (y: number) => center.lat - (y - mapHeight / 2) * latPerPixel,
    precision: viewport ? Math.max(0, Math.ceil(-Math.log10(viewport.degreesPerPixel * 70))) : 0,
  }
}
