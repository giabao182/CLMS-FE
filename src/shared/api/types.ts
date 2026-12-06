import type { LocationStatus } from '../domain/types'

export interface Account {
  id: string
  email: string
}

export interface SecondFactorRequired {
  secondFactorRequired: true
}

export type SecondFactorProof = { code: string } | { recoveryCode: string }

export type TwoStepStatus = { enabled: false } | { enabled: true; recoveryCodesLeft: number }

export interface TwoStepSetup {
  secret: string
  uri: string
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

export type DeliveryProgress = 'WAITING' | 'SENT' | 'FAILED'

export interface DeliveryStatus {
  push: DeliveryProgress
  email: DeliveryProgress | null
}

export interface ActiveAlert {
  id: string
  childId: string
  location: GpsPosition
  delivery: DeliveryStatus
}

export interface OpenAlert extends ActiveAlert {
  childName: string
}

export type Expiring<T> = T & { deadline: number | null }

export interface PolledAlert extends OpenAlert {
  freshForMs: number | null
}

export interface PushSubscriptionBody {
  endpoint: string
  expirationTime?: number | null
  keys: { p256dh: string; auth: string }
}

export interface MonitoringWarning {
  id: string
  startedAt: string
  lastUpdatedAt: string | null
  delivery: DeliveryStatus
}

export interface GeofenceSnapshot {
  childId: string
  geofence: Geofence | null
  monitoringEnabled: boolean
  result: LocationStatus | null
  freshForMs: number | null
  activeAlert: ActiveAlert | null
  monitoringWarning: MonitoringWarning | null
}

export type ChildLocationReport = { childId: string } & (
  | { location: null; locationStatus: 'UNAVAILABLE'; freshForMs: null }
  | { location: GpsPosition; locationStatus: 'FRESH'; freshForMs: number }
  | { location: GpsPosition; locationStatus: 'LAST_KNOWN'; freshForMs: null }
)
