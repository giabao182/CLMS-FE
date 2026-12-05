import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useSession } from '../shared/sessionContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Notice } from '../components/ui/Notice'
import { ApiError } from '../shared/api/client'
import styles from '../layouts/AppLayout.module.css'

export function SessionGuard() {
  const { key } = useLocation()
  return <CheckedPage key={key} />
}

function CheckedPage() {
  const { phase, refresh } = useSession()
  const [status, setStatus] = useState<'checking' | 'ready' | 'unauthorized' | 'error'>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    const recheck = () => {
      setStatus('checking')
      setAttempt((value) => value + 1)
    }
    const onHide = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      current = false
      flushSync(() => setStatus('checking'))
    }
    const onRestore = (event: PageTransitionEvent) => {
      if (event.persisted) recheck()
    }
    refresh().then(
      () => { if (current) setStatus('ready') },
      (error: unknown) => {
        if (current) setStatus(error instanceof ApiError && error.status === 401 ? 'unauthorized' : 'error')
      },
    )
    window.addEventListener('pagehide', onHide)
    window.addEventListener('pageshow', onRestore)
    return () => {
      current = false
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('pageshow', onRestore)
    }
  }, [attempt, refresh])

  if (status === 'unauthorized' || (status === 'ready' && phase === 'anonymous')) {
    return <Navigate to="/login" replace state={{ signInRequired: true }} />
  }
  if (status === 'ready' && phase === 'authenticated') return <Outlet />
  return <main id="main-content" tabIndex={-1} className={styles.content}>
    {status === 'error' ? <Card>
      <h1>Connection unavailable</h1>
      <Notice tone="danger" role="alert">Your session could not be checked.</Notice>
      <Button onClick={() => {
        setStatus('checking')
        setAttempt((value) => value + 1)
      }}>Try again</Button>
    </Card> : <p role="status">Checking your session…</p>}
  </main>
}
