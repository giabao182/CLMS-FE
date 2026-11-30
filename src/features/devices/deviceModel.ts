import type { Child, Device, DeviceLink, MockDataset, TrackingState } from '../../shared/domain/types'

export interface DeviceOverview {
  device: Device
  link: DeviceLink | undefined
  child: Child | undefined
  tracking: TrackingState | undefined
}

export function buildDeviceOverviews(data: MockDataset): DeviceOverview[] {
  return data.devices.map((device) => {
    const link = data.deviceLinks.find((item) => item.deviceId === device.id)
    const child = link ? data.children.find((item) => item.id === link.childId) : undefined
    const tracking = link
      ? data.trackingStates.find((state) => state.deviceLinkId === link.id)
      : undefined
    return { device, link, child, tracking }
  })
}

export function getUnlinkedChildren(data: MockDataset): Child[] {
  const linkedChildIds = new Set(data.deviceLinks.map((link) => link.childId))
  return data.children.filter((child) => !linkedChildIds.has(child.id))
}
