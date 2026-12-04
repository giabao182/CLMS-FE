import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { Navigate, Outlet } from 'react-router'
import { useSession } from '../shared/sessionContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'

export function SessionGuard() {
  const { phase, refresh } = useSession()
  const [restoring, setRestoring] = useState(false)

  useEffect(() => {
    let active = true
    const onHide = (event: PageTransitionEvent) => {
      if (event.persisted) flushSync(() => setRestoring(true))
    }
    const onRestore = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      setRestoring(true)
      void refresh().catch(() => {}).finally(() => {
        if (active) setRestoring(false)
      })
    }
    window.addEventListener('pagehide', onHide)
    window.addEventListener('pageshow', onRestore)
    return () => {
      active = false
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('pageshow', onRestore)
    }
  }, [refresh])

  if (restoring || phase === 'checking') {
    return <main id="main-content" tabIndex={-1} className="app-content"><p role="status">Checking your session…</p></main>
  }
  if (phase === 'error') {
    return <main id="main-content" tabIndex={-1} className="app-content"><Card><h1>Connection unavailable</h1><p role="alert">Your session could not be checked.</p><Button onClick={() => void refresh().catch(() => {})}>Try again</Button></Card></main>
  }
  if (phase === 'anonymous') return <Navigate to="/login" replace state={{ signInRequired: true }} />
  return <Outlet />
}
