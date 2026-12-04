export interface Account {
  id: string
  email: string
}

export interface ChildProfile {
  id: string
  displayName: string
}

export interface Pairing {
  deviceId: string
  thingId: string
  pairedAt: string
}

export interface Coordinates {
  lat: number
  lon: number
}

export interface GpsPosition extends Coordinates {
  updatedAt: string
}

export type Geofence =
  | { type: 'CIRCLE'; center: Coordinates; radiusMeters: number }
  | { type: 'POLYGON'; points: [Coordinates, Coordinates, Coordinates, Coordinates] }

export type GeofenceResult = 'INSIDE' | 'OUTSIDE' | 'UNKNOWN'

export interface ActiveAlert {
  id: string
  childId: string
  location: GpsPosition
}

export interface GeofenceSnapshot {
  childId: string
  geofence: Geofence | null
  monitoringEnabled: boolean
  result: GeofenceResult | null
  activeAlert: ActiveAlert | null
}

export type ChildLocationReport = { childId: string } & (
  | { location: null; locationStatus: 'UNAVAILABLE' }
  | { location: GpsPosition; locationStatus: 'FRESH' | 'LAST_KNOWN' }
)
