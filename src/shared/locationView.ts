import type { ChildData } from './api/types'

export const childRefreshIntervalMs = 2000

export function locationView(data: ChildData, now: number, connectionFailed: boolean) {
  const unexpired = data.freshUntil === undefined || now < data.freshUntil
  const fresh = !connectionFailed && data.location !== null && data.locationStatus === 'FRESH' && unexpired
  const consistent = data.consistent !== false
  const writeAge = data.monitoringWriteAt === undefined ? Infinity : now - data.monitoringWriteAt
  const recentWrite = writeAge >= 0 && writeAge < childRefreshIntervalMs
  const verified = !connectionFailed && (recentWrite || (consistent && fresh))
  const result = data.snapshot.monitoringEnabled
    ? verified ? data.snapshot.result ?? 'UNKNOWN' : 'UNKNOWN'
    : null
  return { fresh, consistent, result, alert: result === 'OUTSIDE' ? data.snapshot.activeAlert : null }
}

export function formatTimestamp(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'medium',
  }).format(date) + ' (GMT+7)' : 'Unavailable timestamp'
}
