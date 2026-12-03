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

export type ChildLocationReport = { childId: string } & (
  | { location: null; locationStatus: 'UNAVAILABLE' }
  | { location: GpsPosition; locationStatus: 'FRESH' | 'LAST_KNOWN' }
)
