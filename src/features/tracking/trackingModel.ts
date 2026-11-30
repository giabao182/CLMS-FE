import type {
  Child,
  Coordinates,
  Device,
  DeviceLink,
  Geofence,
  MockDataset,
  MonitoringAlert,
  TrackingState,
} from '../../shared/domain/types'

// View model and schematic coordinate projector for S05.
// Never infers INSIDE from coordinates and never computes freshness from Date.now().

export interface LinkedTrackingItem {
  link: DeviceLink
  device: Device | undefined
  tracking: TrackingState | undefined
  activeGeofence: Geofence | undefined
  unreadAlerts: MonitoringAlert[]
}

export interface ChildTrackingEntry {
  child: Child
  linkedDevices: LinkedTrackingItem[]
}

export function buildChildTrackingEntries(data: MockDataset): ChildTrackingEntry[] {
  return data.children.map((child) => ({
    child,
    linkedDevices: data.deviceLinks
      .filter((link) => link.childId === child.id)
      .map((link) => {
        const tracking = data.trackingStates.find((state) => state.deviceLinkId === link.id)
        return {
          link,
          device: data.devices.find((device) => device.id === link.deviceId),
          tracking,
          activeGeofence: data.geofences.find((zone) => zone.id === tracking?.activeGeofenceId),
          unreadAlerts: data.alerts.filter(
            (alert) => alert.deviceLinkId === link.id && alert.readAt === null,
          ),
        }
      }),
  }))
}

export const SCHEMATIC_WIDTH = 600
export const SCHEMATIC_HEIGHT = 380
const PADDING = 46
const METERS_PER_DEGREE_LAT = 111_320

export interface SchematicProjector {
  toPoint: (coords: Coordinates) => { x: number; y: number }
  metersToPixels: (meters: number) => number
  boundsLabel: string
}

/** Projects dataset coordinates onto a fixed SVG canvas preserving approximate ground aspect ratio. */
export function createSchematicProjector(data: MockDataset): SchematicProjector {
  const samplePoints: Coordinates[] = []

  for (const zone of data.geofences) {
    if (zone.shape === 'CIRCLE') {
      const latDelta = zone.radiusMeters / METERS_PER_DEGREE_LAT
      const cosLat = Math.max(0.1, Math.cos((zone.center.latitude * Math.PI) / 180))
      const lonDelta = zone.radiusMeters / (METERS_PER_DEGREE_LAT * cosLat)
      samplePoints.push(
        { latitude: zone.center.latitude - latDelta, longitude: zone.center.longitude - lonDelta },
        { latitude: zone.center.latitude + latDelta, longitude: zone.center.longitude + lonDelta },
      )
    } else {
      samplePoints.push(...zone.vertices)
    }
  }

  for (const state of data.trackingStates) {
    if (state.location.status !== 'UNKNOWN') {
      samplePoints.push(state.location.fix.coordinates)
    }
    if (state.lastKnownFix) {
      samplePoints.push(state.lastKnownFix.coordinates)
    }
  }

  if (samplePoints.length === 0) {
    samplePoints.push(
      { latitude: 10.775, longitude: 106.699 },
      { latitude: 10.78, longitude: 106.704 },
    )
  }

  const lats = samplePoints.map((p) => p.latitude)
  const lons = samplePoints.map((p) => p.longitude)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLon = Math.min(...lons)
  const maxLon = Math.max(...lons)
  const centerLat = (minLat + maxLat) / 2
  const cosLat = Math.max(0.1, Math.cos((centerLat * Math.PI) / 180))

  const spanLat = Math.max(0.003, maxLat - minLat)
  const spanLonMeters = Math.max(0.003, maxLon - minLon) * cosLat
  const drawW = SCHEMATIC_WIDTH - PADDING * 2
  const drawH = SCHEMATIC_HEIGHT - PADDING * 2
  const pixelsPerDegLat = Math.min(drawH / (spanLat * 1.28), drawW / (spanLonMeters * 1.28))

  const centerLon = (minLon + maxLon) / 2

  const toPoint = (coords: Coordinates) => ({
    x: SCHEMATIC_WIDTH / 2 + (coords.longitude - centerLon) * cosLat * pixelsPerDegLat,
    y: SCHEMATIC_HEIGHT / 2 - (coords.latitude - centerLat) * pixelsPerDegLat,
  })

  const metersToPixels = (meters: number) => (meters / METERS_PER_DEGREE_LAT) * pixelsPerDegLat

  const boundsLabel = `${minLat.toFixed(4)}–${maxLat.toFixed(4)}°N, ${minLon.toFixed(4)}–${maxLon.toFixed(4)}°E`
  return { toPoint, metersToPixels, boundsLabel }
}
