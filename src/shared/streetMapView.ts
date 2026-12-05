import type { Coordinates } from './api/types'
import { unwrap } from './geofenceGeometry.ts'

export type MapView = { center: Coordinates; zoom: number } | { bounds: [Coordinates, Coordinates] }

const openStreetMapTiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const streetZoom = 16

export function tileSettings(override?: string) {
  return {
    url: override?.trim() || openStreetMapTiles,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }
}

export const mapPath = (points: Coordinates[]) => unwrap(points)

export function initialView(points: Coordinates[]): MapView {
  if (points.length === 0) return { center: { lat: 0, lon: 0 }, zoom: 2 }
  const path = unwrap(points)
  const latitudes = path.map(({ lat }) => lat)
  const longitudes = path.map(({ lon }) => lon)
  return {
    bounds: [
      { lat: Math.min(...latitudes), lon: Math.min(...longitudes) },
      { lat: Math.max(...latitudes), lon: Math.max(...longitudes) },
    ],
  }
}

export const centerTarget = (position: Coordinates, zoom: number) =>
  ({ center: position, zoom: Math.max(zoom, streetZoom) })

export const markerLabel = (fresh: boolean) => fresh ? 'Current location' : 'Last known location'
