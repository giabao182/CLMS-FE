import { useEffect } from 'react'
import { ApiError } from './api/client'

export const refreshInterval = 2000

export function useRefreshLoop({ enabled, read, onUnavailable, onFailure, restartKey }: {
  enabled: boolean
  restartKey?: unknown
  read: (signal: AbortSignal) => Promise<void>
  onUnavailable: () => void
  onFailure: () => void
}) {
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let reading = false

    const refresh = async () => {
      if (reading || controller.signal.aborted) return
      reading = true
      try {
        await read(controller.signal)
      } catch (failure) {
        if (controller.signal.aborted) return
        if (failure instanceof ApiError && (failure.status === 401 || failure.status === 404)) {
          controller.abort()
          if (failure.status === 404) onUnavailable()
          return
        }
        onFailure()
      } finally {
        reading = false
      }
    }

    const timer = window.setInterval(() => void refresh(), refreshInterval)
    void refresh()
    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [enabled, onFailure, onUnavailable, read, restartKey])
}
