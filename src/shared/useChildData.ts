import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { createChildController } from './childController'

export function useChildData(id: string, poll: boolean) {
  const controller = useMemo(() => createChildController(id), [id])
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot)

  useEffect(() => {
    controller.start()
    const initial = window.setTimeout(() => void controller.refresh(), 0)
    const timer = poll ? window.setInterval(() => void controller.refresh(), 2000) : undefined
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
      controller.stop()
    }
  }, [controller, poll])

  return {
    ...snapshot,
    clearActionError: controller.clearActionError,
    refresh: controller.refresh,
    run: controller.run,
  }
}
