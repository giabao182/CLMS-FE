import type { MockDataset } from '../domain/types'

const asOf = '2026-11-15T09:00:00+07:00'
const insideFix = {
  coordinates: { latitude: 10.7769, longitude: 106.7009 },
  recordedAt: asOf,
}
const outsideFix = {
  coordinates: { latitude: 10.78, longitude: 106.704 },
  recordedAt: asOf,
}

const dataset: MockDataset = {
  isMock: true,
  asOf,
  parent: { id: 'parent-demo', displayName: 'Phụ huynh demo', email: 'parent@example.com' },
  children: [
    { id: 'child-01', displayName: 'Trẻ demo 01' },
    { id: 'child-02', displayName: 'Trẻ demo 02' },
    { id: 'child-03', displayName: 'Trẻ demo 03' },
    { id: 'child-04', displayName: 'Trẻ demo 04' },
    { id: 'child-05', displayName: 'Trẻ demo 05' },
  ],
  devices: [
    { id: 'device-01', displayName: 'Thiết bị demo 01', serialNumber: 'MOCK-001' },
    { id: 'device-02', displayName: 'Thiết bị demo 02', serialNumber: 'MOCK-002' },
    { id: 'device-03', displayName: 'Thiết bị demo 03', serialNumber: 'MOCK-003' },
    { id: 'device-04', displayName: 'Thiết bị demo 04', serialNumber: 'MOCK-004' },
    { id: 'device-05', displayName: 'Thiết bị chưa liên kết (demo)', serialNumber: 'MOCK-005' },
  ],
  deviceLinks: [
    { id: 'link-01', childId: 'child-01', deviceId: 'device-01', linkedAt: '2026-11-14T08:00:00+07:00' },
    { id: 'link-02', childId: 'child-02', deviceId: 'device-02', linkedAt: '2026-11-14T08:00:00+07:00' },
    { id: 'link-03', childId: 'child-03', deviceId: 'device-03', linkedAt: '2026-11-14T08:00:00+07:00' },
    { id: 'link-04', childId: 'child-04', deviceId: 'device-04', linkedAt: '2026-11-14T08:00:00+07:00' },
  ],
  geofences: [
    {
      id: 'zone-circle', name: 'Vùng tròn demo', shape: 'CIRCLE',
      center: { latitude: 10.7769, longitude: 106.7009 }, radiusMeters: 150,
    },
    {
      id: 'zone-four-points', name: 'Vùng bốn điểm demo', shape: 'QUADRILATERAL',
      vertices: [
        { latitude: 10.775, longitude: 106.699 },
        { latitude: 10.775, longitude: 106.702 },
        { latitude: 10.778, longitude: 106.702 },
        { latitude: 10.778, longitude: 106.699 },
      ],
    },
  ],
  trackingStates: [
    {
      deviceLinkId: 'link-01', monitoring: 'ON', activeGeofenceId: 'zone-circle',
      location: { status: 'INSIDE', evaluatedAt: asOf, geofenceId: 'zone-circle', fix: insideFix },
      lastKnownFix: insideFix,
    },
    {
      deviceLinkId: 'link-02', monitoring: 'ON', activeGeofenceId: 'zone-circle',
      location: { status: 'OUTSIDE', evaluatedAt: asOf, geofenceId: 'zone-circle', fix: outsideFix },
      lastKnownFix: outsideFix,
    },
    {
      deviceLinkId: 'link-03', monitoring: 'ON', activeGeofenceId: 'zone-four-points',
      location: { status: 'UNKNOWN', evaluatedAt: asOf, fix: null, reason: 'UNRELIABLE_FIX' },
      lastKnownFix: {
        coordinates: { latitude: 10.776, longitude: 106.7 },
        recordedAt: '2026-11-15T08:30:00+07:00',
      },
    },
    {
      deviceLinkId: 'link-04', monitoring: 'OFF', activeGeofenceId: null,
      location: { status: 'UNKNOWN', evaluatedAt: asOf, fix: null, reason: 'NOT_EVALUATED' },
      lastKnownFix: null,
    },
  ],
  alerts: [
    {
      id: 'alert-01', deviceLinkId: 'link-02', kind: 'OUTSIDE', occurredAt: asOf,
      readAt: null, monitoringAtEvent: 'ON', geofenceId: 'zone-circle', fix: outsideFix,
    },
    {
      id: 'alert-02', deviceLinkId: 'link-03', kind: 'MONITORING_INTERRUPTED', occurredAt: asOf,
      readAt: null, monitoringAtEvent: 'ON', reason: 'UNRELIABLE_FIX',
    },
  ],
}

/** Mỗi nơi gọi nhận bản sao riêng; không chia sẻ mutation giữa các feature. */
export function createMockDataset(): MockDataset {
  return structuredClone(dataset)
}
