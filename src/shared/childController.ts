import { api, ApiError, errorText, samePosition } from './api/client.ts'
import type { ChildData, MonitoringSnapshot } from './api/types.ts'

export type ChildMutationOutcome = 'synced' | 'saved_unverified' | 'failed'

export interface ChildResourceSnapshot {
  data: ChildData | null
  fetchedAt: number
  loading: boolean
  busy: boolean
  readError: string
  actionError: string
  unavailable: boolean
}

export interface ChildMutationOptions<T> {
  apply?: (current: ChildData, result: T) => ChildData
  onSuccess?: (result: T) => void
  formatError?: (error: unknown) => string
}

export interface ChildControllerDeps {
  loadChild?: (id: string, signal?: AbortSignal) => Promise<ChildData>
  now?: () => number
}

export function applyMonitoringSnapshot(current: ChildData, snapshot: MonitoringSnapshot, receivedAt = Date.now()): ChildData {
  return {
    ...current,
    snapshot,
    consistent: !snapshot.monitoringEnabled,
    monitoringWriteAt: receivedAt,
  }
}

export function createChildController(id: string, deps: ChildControllerDeps = {}) {
  const loadChild = deps.loadChild ?? api.child
  const clock = deps.now ?? Date.now
  let snapshot: ChildResourceSnapshot = {
    data: null,
    fetchedAt: 0,
    loading: true,
    busy: false,
    readError: '',
    actionError: '',
    unavailable: false,
  }
  let stopped = false
  let reading = false
  let writing = false
  let readRequest: AbortController | null = null
  let mutationRequest: AbortController | null = null
  const listeners = new Set<() => void>()

  const patch = (changes: Partial<ChildResourceSnapshot>) => {
    snapshot = { ...snapshot, ...changes }
    for (const listener of listeners) listener()
  }

  const refresh = async (clearAction = false): Promise<boolean> => {
    if (clearAction && snapshot.actionError) patch({ actionError: '' })
    if (reading || writing || stopped) return false
    reading = true
    const controller = new AbortController()
    readRequest = controller
    try {
      const result = await loadChild(id, controller.signal)
      if (!stopped && !controller.signal.aborted && readRequest === controller) {
        readRequest = null
        reading = false
        const fetchedAt = clock()
        const candidateDeadline =
          result.locationStatus === 'FRESH' && result.freshForMs != null
            ? fetchedAt + result.freshForMs
            : undefined
        const previous = snapshot.data
        const freshUntil =
          candidateDeadline !== undefined &&
          previous &&
          samePosition(previous.location, result.location) &&
          previous.freshUntil !== undefined
            ? Math.min(previous.freshUntil, candidateDeadline)
            : candidateDeadline
        patch({
          data: candidateDeadline !== undefined ? { ...result, freshUntil } : result,
          fetchedAt,
          readError: '',
          unavailable: false,
          loading: false,
        })
        return true
      }
      return false
    } catch (failure) {
      if (!stopped && !controller.signal.aborted && readRequest === controller) {
        const is404 = failure instanceof ApiError && failure.status === 404
        patch({
          readError: errorText(failure),
          ...(is404 ? { data: null, unavailable: true } : {}),
          loading: false,
        })
      }
      return false
    } finally {
      if (readRequest === controller) {
        readRequest = null
        reading = false
        if (!stopped && snapshot.loading) patch({ loading: false })
      }
    }
  }

  const run = async <T>(
    operation: (signal: AbortSignal) => Promise<T>,
    options: ChildMutationOptions<T> = {},
  ): Promise<ChildMutationOutcome> => {
    if (writing || stopped) return 'failed'
    writing = true
    readRequest?.abort()
    readRequest = null
    reading = false
    const controller = new AbortController()
    mutationRequest = controller
    patch({ busy: true, actionError: '' })
    try {
      const result = await operation(controller.signal)
      if (stopped || controller.signal.aborted || mutationRequest !== controller) {
        return 'failed'
      }
      options.onSuccess?.(result)
      if (options.apply && snapshot.data !== null) {
        patch({ data: options.apply(snapshot.data, result) })
      }
    } catch (failure) {
      const isCurrent = mutationRequest === controller
      if (isCurrent) {
        mutationRequest = null
        writing = false
      }
      if (!stopped && !controller.signal.aborted && isCurrent) {
        const is404 = failure instanceof ApiError && failure.status === 404
        patch({
          actionError: (options.formatError ?? errorText)(failure),
          ...(is404 ? { data: null, unavailable: true } : {}),
          loading: false,
          busy: false,
        })
      }
      return 'failed'
    }

    if (mutationRequest === controller) writing = false
    try {
      const refreshed = await refresh()
      return refreshed ? 'synced' : 'saved_unverified'
    } finally {
      if (mutationRequest === controller) {
        mutationRequest = null
        if (!stopped) patch({ busy: false })
      }
    }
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
      readRequest?.abort()
      mutationRequest?.abort()
      readRequest = null
      mutationRequest = null
      reading = false
      writing = false
    },
    clearActionError: () => {
      if (snapshot.actionError) patch({ actionError: '' })
    },
    refresh,
    run,
  }
}
