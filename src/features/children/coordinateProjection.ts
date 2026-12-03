import type { Coordinates } from '../../shared/api/types'

export const mapWidth = 640
export const mapHeight = 360

export interface CoordinateViewport {
  center: Coordinates
  degreesPerPixel: number
}

const wrapLongitude = (degrees: number) => ((degrees + 180) % 360 + 360) % 360 - 180
const longitudeFactor = (latitude: number) => Math.max(0.001, Math.cos(latitude * Math.PI / 180))

export function fitPosition(viewport: CoordinateViewport | null, position: Coordinates): CoordinateViewport {
  if (!viewport) return { center: { lat: position.lat, lon: position.lon }, degreesPerPixel: 0.00001 }

  const { center, degreesPerPixel } = viewport
  const dx = wrapLongitude(position.lon - center.lon) * longitudeFactor(center.lat)
  const dy = position.lat - center.lat
  const requiredScale = Math.max(Math.abs(dx) / (mapWidth / 2 - 60), Math.abs(dy) / (mapHeight / 2 - 54))
  if (requiredScale <= degreesPerPixel) return viewport
  return { center, degreesPerPixel: degreesPerPixel * 2 ** Math.ceil(Math.log2(requiredScale / degreesPerPixel)) }
}

export function coordinateProjection(viewport: CoordinateViewport | null) {
  const center = viewport?.center ?? { lat: 0, lon: 0 }
  const latPerPixel = viewport?.degreesPerPixel ?? 180 / mapHeight
  const lonPerPixel = viewport ? viewport.degreesPerPixel / longitudeFactor(center.lat) : 360 / mapWidth
  return {
    project: ({ lat, lon }: Coordinates) => ({
      x: mapWidth / 2 + wrapLongitude(lon - center.lon) / lonPerPixel,
      y: mapHeight / 2 - (lat - center.lat) / latPerPixel,
    }),
    longitudeAt: (x: number) => wrapLongitude(center.lon + (x - mapWidth / 2) * lonPerPixel),
    latitudeAt: (y: number) => center.lat - (y - mapHeight / 2) * latPerPixel,
    precision: viewport ? Math.max(0, Math.ceil(-Math.log10(viewport.degreesPerPixel * 70))) : 0,
  }
}
