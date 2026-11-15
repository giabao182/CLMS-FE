/** Quy ước frontend/mock; chưa phải schema API hoặc bằng chứng xác thực. */
export type LocationStatus = 'INSIDE' | 'OUTSIDE' | 'UNKNOWN'
export type MonitoringStatus = 'ON' | 'OFF'

/** Chuỗi ISO 8601 có múi giờ; hiển thị bằng en-GB, Asia/Ho_Chi_Minh. */
export type Timestamp = string

export interface Coordinates {
  latitude: number
  longitude: number
}

export interface LocationFix {
  coordinates: Coordinates
  recordedAt: Timestamp
}

export interface ParentProfile {
  id: string
  displayName: string
  email: string
}

export interface Child {
  id: string
  displayName: string
}

export interface Device {
  id: string
  displayName: string
  serialNumber: string
  // Không suy ra nguồn điện/kết nối thiết bị từ trạng thái giám sát.
}

export interface DeviceLink {
  id: string
  childId: string
  deviceId: string
  linkedAt: Timestamp
}

interface GeofenceBase {
  id: string
  name: string
}

export type Geofence = GeofenceBase & (
  | { shape: 'CIRCLE'; center: Coordinates; radiusMeters: number }
  | {
    shape: 'QUADRILATERAL'
    /** Bốn đỉnh theo thứ tự đường biên; cạnh cuối tự nối về đỉnh đầu. */
    vertices: [Coordinates, Coordinates, Coordinates, Coordinates]
  }
)

export type UnknownLocationReason =
  | 'NO_FIX'
  | 'UNRELIABLE_FIX'
  | 'NO_GEOFENCE'
  | 'NOT_EVALUATED'

/** Kết quả tại evaluatedAt, không tự tính INSIDE chỉ vì có tọa độ. */
export type LocationAssessment =
  | {
    status: Exclude<LocationStatus, 'UNKNOWN'>
    evaluatedAt: Timestamp
    geofenceId: string
    fix: LocationFix
  }
  | {
    status: 'UNKNOWN'
    evaluatedAt: Timestamp
    fix: null
    reason: UnknownLocationReason
  }

export interface TrackingState {
  deviceLinkId: string
  monitoring: MonitoringStatus
  activeGeofenceId: string | null
  location: LocationAssessment
  /** Chỉ hiển thị “Last known location” kèm recordedAt, không dùng để thay UNKNOWN. */
  lastKnownFix: LocationFix | null
}

interface AlertBase {
  id: string
  deviceLinkId: string
  occurredAt: Timestamp
  /** null = chưa đọc; đọc không đồng nghĩa sự cố đã được giải quyết. */
  readAt: Timestamp | null
  /** Bối cảnh lịch sử lúc phát sinh, độc lập trạng thái giám sát bây giờ. */
  monitoringAtEvent: 'ON'
}

export type MonitoringAlert = AlertBase & (
  | { kind: 'OUTSIDE'; geofenceId: string; fix: LocationFix }
  | { kind: 'MONITORING_INTERRUPTED'; reason: 'NO_FIX' | 'UNRELIABLE_FIX' }
)

export interface MockDataset {
  isMock: true
  /** Mốc của kịch bản giả lập, không phải thời gian cập nhật thật. */
  asOf: Timestamp
  parent: ParentProfile
  children: Child[]
  devices: Device[]
  deviceLinks: DeviceLink[]
  geofences: Geofence[]
  trackingStates: TrackingState[]
  alerts: MonitoringAlert[]
}
