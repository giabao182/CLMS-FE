import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createSessionController } from '../shared/sessionController'
import { SessionContext } from '../shared/sessionContext'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(() => createSessionController())
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot)

  useEffect(() => {
    controller.start()
    window.addEventListener('clms-session-expired', controller.expire)
    window.addEventListener('clms-session-changed', controller.reset)
    const timer = window.setTimeout(() => void controller.refresh().catch(() => {}), 0)
    return () => {
      window.removeEventListener('clms-session-expired', controller.expire)
      window.removeEventListener('clms-session-changed', controller.reset)
      window.clearTimeout(timer)
      controller.stop()
    }
  }, [controller])

  return (
    <SessionContext
      value={{
        phase: snapshot.phase,
        children: snapshot.children,
        refresh: controller.refresh,
        establish: controller.establish,
        syncChild: controller.syncChild,
        signOut: controller.signOut,
      }}
    >
      {children}
    </SessionContext>
  )
}
