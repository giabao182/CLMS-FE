import type {
  Account, ChildLocationReport, ChildProfile, Expiring, Geofence, GeofenceSnapshot, Pairing, PolledAlert, PushSubscriptionBody,
  SecondFactorProof, SecondFactorRequired, TwoStepSetup, TwoStepStatus,
} from './types'

export class ApiError extends Error {
  readonly status: number
  readonly retryAfterSeconds: number | null

  constructor(status: number, retryAfterSeconds: number | null = null) {
    super(`API request failed (${status})`)
    this.name = 'ApiError'
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
  }
}

function retryAfter(response: Response): number | null {
  const value = response.headers.get('Retry-After') ?? ''
  return /^[0-9]+$/.test(value) ? Number(value) : null
}

function waitText({ retryAfterSeconds }: ApiError): string {
  if (retryAfterSeconds === null) return 'Too many attempts. Wait a few minutes and try again.'
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60))
  return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    const messages: Record<number, string> = {
      400: 'Check the details you entered.',
      401: 'Your session has ended. Please sign in again.',
      403: 'This change was not allowed. Reload the page and try again.',
      404: 'This child profile is unavailable for your account.',
    }
    if (error.status === 429) return waitText(error)
    return messages[error.status] ?? 'Something went wrong. Please try again.'
  }
  return 'Cannot connect to CLMS. Check your internet connection and try again.'
}

let authEpoch = 0

const proofFields = (proof: SecondFactorProof): SecondFactorProof =>
  'code' in proof ? { code: proof.code } : { recoveryCode: proof.recoveryCode }

function sessionChanged() {
  authEpoch++
  window.dispatchEvent(new Event('clms-session-changed'))
}

const childPath = (id: string) => `/children/${encodeURIComponent(id)}`

function expiring<T extends { freshForMs: number | null }>(sentAt: number, value: T): Expiring<T> {
  const deadline = value.freshForMs === null ? null : sentAt + value.freshForMs
  return { ...value, deadline: deadline !== null && deadline > performance.now() ? deadline : null }
}

async function requestResponse(
  path: string, method = 'GET', body?: unknown, signal?: AbortSignal, protectedRequest = true,
): Promise<Response> {
  const requestEpoch = authEpoch
  const response = await fetch(path, {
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
    throw new ApiError(response.status, retryAfter(response))
  }
  return response
}

async function request<T>(
  path: string, method = 'GET', body?: unknown, signal?: AbortSignal, protectedRequest = true,
): Promise<T> {
  const response = await requestResponse(path, method, body, signal, protectedRequest)
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

async function requestChild(id: string, method: 'GET' | 'PATCH', body?: { displayName: string }, signal?: AbortSignal) {
  const profile = await request<ChildProfile>(childPath(id), method, body, signal)
  if (profile.id !== id) throw new Error('Mismatched child response')
  return profile
}

async function requestGeofence(
  id: string, path: string, method: 'GET' | 'PUT', body?: unknown, signal?: AbortSignal,
): Promise<Expiring<GeofenceSnapshot>> {
  const sentAt = performance.now()
  const snapshot = await request<GeofenceSnapshot>(`${childPath(id)}/geofence${path}`, method, body, signal)
  if (snapshot.childId !== id || (snapshot.activeAlert && snapshot.activeAlert.childId !== id)) {
    throw new Error('Mismatched child response')
  }
  return expiring(sentAt, snapshot)
}

export const api = {
  register: (email: string, password: string, signal?: AbortSignal) =>
    request<Account>('/auth/register', 'POST', { email, password }, signal, false),
  async login(email: string, password: string, signal?: AbortSignal): Promise<Account | SecondFactorRequired> {
    const result = await request<Account | SecondFactorRequired>('/auth/login', 'POST', { email, password }, signal, false)
    sessionChanged()
    return result
  },
  async secondFactor(proof: SecondFactorProof, signal?: AbortSignal): Promise<Account> {
    const account = await request<Account>('/auth/second-factor', 'POST', proofFields(proof), signal, false)
    sessionChanged()
    return account
  },
  twoStep: (signal?: AbortSignal) => request<TwoStepStatus>('/auth/two-step', 'GET', undefined, signal),
  startTwoStep: (signal?: AbortSignal) => request<TwoStepSetup>('/auth/two-step/enrollment', 'POST', undefined, signal),
  async confirmTwoStep(code: string, signal?: AbortSignal): Promise<string[]> {
    authEpoch++
    const { recoveryCodes } = await request<{ recoveryCodes: string[] }>('/auth/two-step/confirmation', 'POST', { code }, signal)
    authEpoch++
    return recoveryCodes
  },
  turnOffTwoStep: (password: string, proof: SecondFactorProof, signal?: AbortSignal) =>
    request<void>('/auth/two-step', 'DELETE', { password, ...proofFields(proof) }, signal),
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
  createChild: (displayName: string, signal?: AbortSignal) =>
    request<ChildProfile>('/children', 'POST', { displayName }, signal),
  child: (id: string, signal?: AbortSignal) => requestChild(id, 'GET', undefined, signal),
  renameChild: (id: string, displayName: string, signal?: AbortSignal) =>
    requestChild(id, 'PATCH', { displayName }, signal),
  async pairing(id: string, signal?: AbortSignal) {
    const { pairing } = await request<{ pairing: Pairing | null }>(`${childPath(id)}/pairing`, 'GET', undefined, signal)
    return pairing
  },
  async pair(id: string, code: string, signal?: AbortSignal) {
    const { pairing } = await request<{ pairing: Pairing }>(`${childPath(id)}/pairing`, 'POST', { code }, signal)
    return pairing
  },
  unpair: (id: string, deviceId: string, signal?: AbortSignal) =>
    request<void>(`${childPath(id)}/pairing`, 'DELETE', { deviceId }, signal),
  async location(id: string, signal?: AbortSignal) {
    const sentAt = performance.now()
    const report = await request<ChildLocationReport>(`${childPath(id)}/location`, 'GET', undefined, signal)
    if (report.childId !== id) throw new Error('Mismatched child response')
    return expiring(sentAt, report)
  },
  geofence: (id: string, signal?: AbortSignal) => requestGeofence(id, '', 'GET', undefined, signal),
  saveGeofence: (id: string, geofence: Geofence, signal?: AbortSignal) => requestGeofence(id, '', 'PUT', geofence, signal),
  setMonitoring: (id: string, enabled: boolean, signal?: AbortSignal) =>
    requestGeofence(id, '/monitoring', 'PUT', { enabled }, signal),
  async alerts(signal?: AbortSignal) {
    const sentAt = performance.now()
    const alerts = await request<PolledAlert[]>('/notifications/alerts', 'GET', undefined, signal)
    return alerts.map((alert) => expiring(sentAt, alert))
  },
  async pushKey(signal?: AbortSignal) {
    const { publicKey } = await request<{ publicKey: string | null }>('/notifications/push-key', 'GET', undefined, signal)
    return publicKey
  },
  registerPush: ({ endpoint, expirationTime, keys }: PushSubscriptionBody, signal?: AbortSignal) =>
    request<void>('/notifications/subscriptions', 'PUT',
      { endpoint, expirationTime: expirationTime ?? null, keys: { p256dh: keys.p256dh, auth: keys.auth } }, signal),
  removePush: (endpoint: string, signal?: AbortSignal) =>
    request<void>('/notifications/subscriptions', 'DELETE', { endpoint }, signal),
}
