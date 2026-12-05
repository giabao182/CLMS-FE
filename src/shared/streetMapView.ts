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

const turnsToward = (longitude: number, reference?: number) =>
  reference === undefined ? 0 : Math.round((reference - longitude) / 360) * 360

export const mapPoint = (point: Coordinates, reference?: number): Coordinates =>
  ({ lat: point.lat, lon: point.lon + turnsToward(point.lon, reference) })

export function mapPath(points: Coordinates[], reference?: number): Coordinates[] {
  const path = unwrap(points)
  const shift = path.length ? turnsToward(path[0].lon, reference) : 0
  return shift ? path.map(({ lat, lon }) => ({ lat, lon: lon + shift })) : path
}

export function initialView(points: Coordinates[], reference?: number): MapView {
  if (points.length === 0) return { center: { lat: 0, lon: 0 }, zoom: 2 }
  const path = mapPath(points, reference)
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
