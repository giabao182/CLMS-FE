import { api, ApiError } from './api/client.ts'
import type { ChildProfile } from './api/types.ts'

export interface SessionSnapshot {
  phase: 'checking' | 'authenticated' | 'anonymous' | 'error'
  children: ChildProfile[]
}

interface ActiveCheck {
  controller: AbortController
  reason: 'none' | 'superseded' | 'expired' | 'stopped'
  epoch: number
}

export interface SessionDeps {
  loadChildren?: (signal?: AbortSignal) => Promise<ChildProfile[]>
  logout?: () => Promise<void>
}

export function createSessionController(deps: SessionDeps = {}) {
  const loadChildren = deps.loadChildren ?? api.children
  const logout = deps.logout ?? api.logout
  let snapshot: SessionSnapshot = { phase: 'checking', children: [] }
  let active: ActiveCheck | null = null
  let epoch = 0
  let stopped = false
  const listeners = new Set<() => void>()

  const update = (next: SessionSnapshot) => {
    snapshot = next
    for (const listener of listeners) listener()
  }

  const expire = () => {
    epoch++
    const current = active
    active = null
    if (current && current.reason === 'none') {
      current.reason = 'expired'
      current.controller.abort(new ApiError(401))
    }
    update({ phase: 'anonymous', children: [] })
  }

  const reset = () => {
    epoch++
    const current = active
    active = null
    if (current && current.reason === 'none') {
      current.reason = 'superseded'
      current.controller.abort()
    }
    update({ phase: 'checking', children: [] })
  }

  const load = async (resetSession: boolean): Promise<void> => {
    const previous = active
    active = null
    if (previous && previous.reason === 'none') {
      previous.reason = 'superseded'
      previous.controller.abort()
    }
    if (resetSession) {
      epoch++
      update({ phase: 'checking', children: [] })
    }
    const entry: ActiveCheck = { controller: new AbortController(), reason: 'none', epoch }
    active = entry
    try {
      const children = await loadChildren(entry.controller.signal)
      if (stopped || entry.reason !== 'none' || active !== entry || entry.epoch !== epoch) {
        if (entry.reason === 'expired') throw new ApiError(401)
        throw new DOMException('Session check cancelled', 'AbortError')
      }
      active = null
      update({ phase: 'authenticated', children })
    } catch (error) {
      if (active === entry) active = null
      if (stopped || entry.reason === 'stopped' || entry.reason === 'superseded') {
        throw error instanceof DOMException && error.name === 'AbortError'
          ? error
          : new DOMException('Session check cancelled', 'AbortError')
      }
      if (entry.reason === 'expired' || (error instanceof ApiError && error.status === 401)) {
        if (entry.epoch === epoch) {
          epoch++
          update({ phase: 'anonymous', children: [] })
        }
        throw error instanceof ApiError && error.status === 401 ? error : new ApiError(401)
      }
      if (entry.epoch === epoch && (resetSession || snapshot.phase !== 'authenticated')) {
        update({ phase: 'error', children: [] })
      }
      throw error
    }
  }

  const syncChild = (profile: ChildProfile) => {
    if (snapshot.phase !== 'authenticated') return
    if (!snapshot.children.some((item) => item.id === profile.id)) return
    update({
      phase: 'authenticated',
      children: snapshot.children.map((item) => (item.id === profile.id ? profile : item)),
    })
  }

  const addChild = async (profile: ChildProfile) => {
    if (snapshot.phase !== 'authenticated') return
    if (!snapshot.children.some((item) => item.id === profile.id)) {
      update({ phase: 'authenticated', children: [...snapshot.children, profile] })
    }
    await load(false).catch(() => undefined)
  }

  const signOut = async () => {
    const signOutEpoch = epoch
    try {
      await logout()
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error
    }
    if (signOutEpoch === epoch) expire()
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    start: () => { stopped = false },
    stop: () => {
      stopped = true
      epoch++
      const current = active
      active = null
      if (current && current.reason === 'none') {
        current.reason = 'stopped'
        current.controller.abort()
      }
    },
    expire,
    reset,
    refresh: () => load(false),
    establish: () => load(true),
    syncChild,
    addChild,
    signOut,
  }
}
