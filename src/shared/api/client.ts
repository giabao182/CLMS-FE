import type { Account, ChildData, ChildProfile, Geofence, LocationStatus, MonitoringSnapshot, Pairing, Position } from './types'

export class ApiError extends Error {
  readonly status: number
  constructor(status: number) {
    super(`API request failed (${status})`)
    this.name = 'ApiError'
    this.status = status
  }
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    const messages: Record<number, string> = {
      400: 'Check the supplied fields, pairing code or geofence geometry.',
      401: 'Your session has ended. Please sign in again.',
      403: 'The server refused this write. Open the website on localhost and check the same-origin proxy.',
      404: 'This child profile is unavailable for your account.',
      409: 'The operation conflicts with existing data. Refresh and check the saved configuration.',
    }
    return messages[error.status] ?? 'The server could not complete the request. Please try again.'
  }
  return 'Cannot reach the server. Check your connection and try again.'
}

let authEpoch = 0
const maxFreshGpsAgeMs = 5000

async function requestResponse(path: string, method = 'GET', body?: unknown, signal?: AbortSignal, protectedRequest = true): Promise<Response> {
  const requestEpoch = authEpoch
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.any([AbortSignal.timeout(10000), ...(signal ? [signal] : [])]),
  })
  if (!response.ok) {
    if (response.status === 401 && protectedRequest && !signal?.aborted && requestEpoch === authEpoch) {
      window.dispatchEvent(new Event('clms-session-expired'))
    }
    throw new ApiError(response.status)
  }
  return response
}

export async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal, protectedRequest = true): Promise<T> {
  const response = await requestResponse(path, method, body, signal, protectedRequest)
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export function samePosition(left: Position | null, right: Position | null): boolean {
  if (left === null || right === null) return left === right
  return left.lat === right.lat && left.lon === right.lon && left.updatedAt === right.updatedAt
}

function assertSnapshotChild(id: string, snapshot: MonitoringSnapshot): MonitoringSnapshot {
  if (snapshot.childId !== id || (snapshot.activeAlert && snapshot.activeAlert.childId !== id)) {
    throw new Error('Mismatched child response')
  }
  return snapshot
}

function alertConsistentWithLocation(location: Position | null, snapshot: MonitoringSnapshot): boolean {
  if (!snapshot.activeAlert) return true
  if (!location) return false
  const alertTime = Date.parse(snapshot.activeAlert.location.updatedAt)
  const locationTime = Date.parse(location.updatedAt)
  return Number.isFinite(alertTime) && Number.isFinite(locationTime) && alertTime <= locationTime
}

export const childPath = (id: string) => `/children/${encodeURIComponent(id)}`
export const api = {
  register: (email: string, password: string, signal?: AbortSignal) => request<Account>('/auth/register', 'POST', { email, password }, signal, false),
  async login(email: string, password: string, signal?: AbortSignal): Promise<Account> {
    const account = await request<Account>('/auth/login', 'POST', { email, password }, signal, false)
    authEpoch++
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('clms-session-changed'))
    return account
  },
  async logout(): Promise<void> {
    try {
      await request<void>('/auth/logout', 'POST')
      authEpoch++
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) authEpoch++
      throw error
    }
  },
  children: (signal?: AbortSignal) => request<ChildProfile[]>('/children', 'GET', undefined, signal),
  async rename(id: string, displayName: string, signal?: AbortSignal): Promise<ChildProfile> {
    const profile = await request<ChildProfile>(childPath(id), 'PATCH', { displayName }, signal)
    if (profile.id !== id) throw new Error('Mismatched child response')
    return profile
  },
  pair: (id: string, code: string, signal?: AbortSignal) => request<{ pairing: Pairing }>(`${childPath(id)}/pairing`, 'POST', { code }, signal),
  async saveGeofence(id: string, geofence: Geofence, signal?: AbortSignal): Promise<MonitoringSnapshot> {
    const snapshot = await request<MonitoringSnapshot>(`${childPath(id)}/geofence`, 'PUT', geofence, signal)
    return assertSnapshotChild(id, snapshot)
  },
  async monitor(id: string, enabled: boolean, signal?: AbortSignal): Promise<MonitoringSnapshot> {
    const snapshot = await request<MonitoringSnapshot>(`${childPath(id)}/geofence/monitoring`, 'PUT', { enabled }, signal)
    return assertSnapshotChild(id, snapshot)
  },
  async child(id: string, signal?: AbortSignal): Promise<ChildData> {
    const path = childPath(id)
    const readLocation = async () => {
      const response = await requestResponse(`${path}/location`, 'GET', undefined, signal)
      const result = await response.json() as { childId: string; location: Position | null; locationStatus: LocationStatus }
      if (result.childId !== id) throw new Error('Mismatched child response')
      if (result.locationStatus !== 'FRESH' || !result.location) {
        return { ...result, freshForMs: null }
      }
      const serverTime = Date.parse(response.headers.get('Date') ?? '')
      const updatedAt = Date.parse(result.location.updatedAt)
      const age = Number.isFinite(serverTime) && Number.isFinite(updatedAt) ? Math.max(0, serverTime - updatedAt) : 0
      return { ...result, freshForMs: Math.max(1, maxFreshGpsAgeMs + 1 - age) }
    }
    const readSnapshot = async () => assertSnapshotChild(id, await request<MonitoringSnapshot>(`${path}/geofence`, 'GET', undefined, signal))
    const [profile, pairing, initialLocation] = await Promise.all([
      request<ChildProfile>(path, 'GET', undefined, signal),
      request<{ pairing: Pairing | null }>(`${path}/pairing`, 'GET', undefined, signal),
      readLocation(),
    ])
    if (profile.id !== id) {
      throw new Error('Mismatched child response')
    }
    let beforeLocation = initialLocation
    let snapshot = await readSnapshot()
    let afterLocation = await readLocation()
    for (let attempt = 0; attempt < 2 && !samePosition(beforeLocation.location, afterLocation.location); attempt++) {
      beforeLocation = afterLocation
      snapshot = await readSnapshot()
      afterLocation = await readLocation()
    }
    const consistent =
      samePosition(beforeLocation.location, afterLocation.location) &&
      alertConsistentWithLocation(afterLocation.location, snapshot)
    return {
      profile, pairing: pairing.pairing, location: afterLocation.location,
      locationStatus: afterLocation.locationStatus, freshForMs: afterLocation.freshForMs,
      snapshot, consistent,
    }
  },
}
