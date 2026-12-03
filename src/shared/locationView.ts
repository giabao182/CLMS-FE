import type { ChildData } from './api/types'

export function locationView(data: ChildData, now: number, connectionFailed: boolean) {
  const timestamp = data.location ? Date.parse(data.location.updatedAt) : NaN
  const age = now - timestamp
  const fresh = Number.isFinite(age) && age >= 0 && age <= 5000
  const consistent = data.consistent !== false
  const result = data.snapshot.monitoringEnabled
    ? connectionFailed || !consistent || !fresh ? 'UNKNOWN' : data.snapshot.result ?? 'UNKNOWN'
    : null
  return { fresh, consistent, result, alert: result === 'OUTSIDE' ? data.snapshot.activeAlert : null }
}

export function formatTimestamp(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'medium',
  }).format(date) + ' (GMT+7)' : 'Unavailable timestamp'
}
