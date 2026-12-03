import type { ChildData } from './api/types'

const freshnessWindowMs = 5000

function withinFreshnessWindow(age: number) {
  return age >= 0 && age <= freshnessWindowMs
}

export function locationView(data: ChildData, now: number, connectionFailed: boolean) {
  const timestamp = data.location ? Date.parse(data.location.updatedAt) : NaN
  const fresh = !connectionFailed && data.locationStatus === 'FRESH' && withinFreshnessWindow(now - timestamp)
  const consistent = data.consistent !== false
  const recentWrite = data.monitoringWriteAt !== undefined && withinFreshnessWindow(now - data.monitoringWriteAt)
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
