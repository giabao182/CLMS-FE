import type {
  Child,
  Device,
  DeviceLink,
  Geofence,
  MockDataset,
  MonitoringAlert,
  TrackingState,
} from '../../shared/domain/types'

export interface AlertOverview {
  alert: MonitoringAlert
  link: DeviceLink | undefined
  child: Child | undefined
  device: Device | undefined
  tracking: TrackingState | undefined
  geofence: Geofence | undefined
}

export function buildAlertOverviews(data: MockDataset): AlertOverview[] {
  return data.alerts.map((alert) => {
    const link = data.deviceLinks.find((item) => item.id === alert.deviceLinkId)
    const child = link ? data.children.find((item) => item.id === link.childId) : undefined
    const device = link ? data.devices.find((item) => item.id === link.deviceId) : undefined
    const tracking = link
      ? data.trackingStates.find((state) => state.deviceLinkId === link.id)
      : undefined
    const geofence =
      alert.kind === 'OUTSIDE'
        ? data.geofences.find((zone) => zone.id === alert.geofenceId)
        : undefined
    return { alert, link, child, device, tracking, geofence }
  })
}
