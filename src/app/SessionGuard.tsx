import { Navigate, Outlet } from 'react-router'
import { useSession } from '../shared/sessionContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'

export function SessionGuard() {
  const session = useSession()
  if (session.phase === 'checking') return <main id="main-content" tabIndex={-1} className="app-content"><p role="status">Checking your session…</p></main>
  if (session.phase === 'error') return <main id="main-content" tabIndex={-1} className="app-content"><Card><h1>Connection unavailable</h1><p role="alert">Your session could not be checked.</p><Button onClick={() => void session.refresh().catch(() => {})}>Try again</Button></Card></main>
  if (session.phase === 'anonymous') return <Navigate to="/login" replace state={{ signInRequired: true }} />
  return <Outlet />
}
