import type {
  Coordinates,
  MonitoringAlert,
  Timestamp,
  UnknownLocationReason,
} from './domain/types'

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'short',
})

/** Formats an ISO 8601 timestamp in en-GB locale and Asia/Ho_Chi_Minh timezone. */
export function formatTime(value: Timestamp): string {
  return timeFormatter.format(new Date(value))
}

/** Formats latitude/longitude coordinates to 5 decimal places. */
export function formatCoordinates({ latitude, longitude }: Coordinates): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
}

export const unknownReasonText: Record<UnknownLocationReason, string> = {
  NO_FIX: 'No location fix has been received.',
  UNRELIABLE_FIX: 'The latest location fix is not reliable enough to assess.',
  NO_GEOFENCE: 'No active geofence is assigned to evaluate against.',
  NOT_EVALUATED: 'Location is not being evaluated while monitoring is off.',
}

export const alertKindText: Record<MonitoringAlert['kind'], string> = {
  OUTSIDE: 'Out of zone',
  MONITORING_INTERRUPTED: 'Monitoring interruption',
}

export const interruptionReasonText: Record<'NO_FIX' | 'UNRELIABLE_FIX', string> = {
  NO_FIX: 'No location fix was received while monitoring was on.',
  UNRELIABLE_FIX: 'Received location fix was unreliable to determine inside or outside status.',
}

export function noun(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : many
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${noun(count, one, many)}`
}
