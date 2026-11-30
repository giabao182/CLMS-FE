import type {
  Child, Coordinates, Device, DeviceLink, Geofence, MockDataset, MonitoringAlert, Timestamp, TrackingState, UnknownLocationReason,
} from '../../shared/domain/types'

// View model for S04. Joins Child → DeviceLink → Device/TrackingState by ID without assuming
// one device per child (that rule has not been decided). Nothing here infers INSIDE from
// coordinates or computes freshness from the current clock.

export interface LinkedDeviceOverview {
  link: DeviceLink
  device: Device | undefined
  tracking: TrackingState | undefined
  activeGeofence: Geofence | undefined
  unreadAlerts: MonitoringAlert[]
}

export interface ChildOverview {
  child: Child
  linkedDevices: LinkedDeviceOverview[]
}

export interface OverviewSummary {
  children: number
  linkedDevices: number
  unlinkedDevices: number
  monitoringOn: number
  unreadAlerts: number
}

export function buildChildOverviews(data: MockDataset): ChildOverview[] {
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
          unreadAlerts: data.alerts.filter((alert) => alert.deviceLinkId === link.id && alert.readAt === null),
        }
      }),
  }))
}

export function buildSummary(data: MockDataset): OverviewSummary {
  const linkedDeviceIds = new Set(data.deviceLinks.map((link) => link.deviceId))
  return {
    children: data.children.length,
    linkedDevices: data.deviceLinks.length,
    unlinkedDevices: data.devices.filter((device) => !linkedDeviceIds.has(device.id)).length,
    monitoringOn: data.trackingStates.filter((state) => state.monitoring === 'ON').length,
    unreadAlerts: data.alerts.filter((alert) => alert.readAt === null).length,
  }
}

export const unknownReasonText: Record<UnknownLocationReason, string> = {
  NO_FIX: 'No location has been received.',
  UNRELIABLE_FIX: 'The latest location is not reliable enough to assess.',
  NO_GEOFENCE: 'There is no active geofence to assess against.',
  NOT_EVALUATED: 'Location is not being evaluated.',
}

export const alertKindText: Record<MonitoringAlert['kind'], string> = {
  OUTSIDE: 'Out of zone',
  MONITORING_INTERRUPTED: 'Monitoring interruption',
}

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
})

/** e.g. "15 Nov 2026, 09:00 GMT+7" */
export function formatTime(value: Timestamp) {
  return timeFormat.format(new Date(value))
}

export function formatCoordinates({ latitude, longitude }: Coordinates) {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
}

export function noun(count: number, one: string, many = `${one}s`) {
  return count === 1 ? one : many
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${noun(count, one, many)}`
}
