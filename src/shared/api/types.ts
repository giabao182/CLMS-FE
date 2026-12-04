export interface Account { id: string; email: string }
export interface ChildProfile { id: string; displayName: string }
export interface Point { lat: number; lon: number }
export interface Position extends Point { updatedAt: string }
export type LocationStatus = 'FRESH' | 'LAST_KNOWN' | 'UNAVAILABLE'
export interface Pairing { deviceId: string; thingId: string; pairedAt: string }
export type Geofence =
  | { type: 'CIRCLE'; center: Point; radiusMeters: number }
  | { type: 'POLYGON'; points: [Point, Point, Point, Point] }
export interface ActiveAlert { id: string; childId: string; location: Position }
export interface MonitoringSnapshot {
  childId: string
  geofence: Geofence | null
  monitoringEnabled: boolean
  result: 'INSIDE' | 'OUTSIDE' | 'UNKNOWN' | null
  activeAlert: ActiveAlert | null
}
export interface ChildData {
  profile: ChildProfile
  pairing: Pairing | null
  location: Position | null
  locationStatus: LocationStatus
  snapshot: MonitoringSnapshot
  consistent?: boolean
  freshForMs?: number | null
  freshUntil?: number
  monitoringWriteAt?: number
}
