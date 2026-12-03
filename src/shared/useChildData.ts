import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { createChildController } from './childController'
import { childRefreshIntervalMs } from './locationView'

export function useChildData(id: string) {
  const controller = useMemo(() => createChildController(id), [id])
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot)

  useEffect(() => {
    controller.start()
    const initial = window.setTimeout(() => void controller.refresh(), 0)
    const timer = window.setInterval(() => void controller.refresh(), childRefreshIntervalMs)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
      controller.stop()
    }
  }, [controller])

  return {
    ...snapshot,
    clearActionError: controller.clearActionError,
    refresh: controller.refresh,
    run: controller.run,
  }
}
