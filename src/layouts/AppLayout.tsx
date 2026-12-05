import { useEffect, useRef, useState } from 'react'
import { LogOut, ShieldCheck } from 'lucide-react'
import { Outlet } from 'react-router'
import { Brand } from '../components/Brand'
import { Button, ButtonLink } from '../components/ui/Button'
import { Notice } from '../components/ui/Notice'
import { useSession } from '../shared/sessionContext'
import { errorText } from '../shared/api/client'
import { AlertBar } from '../features/alerts/AlertBar'
import { type ProfileAlert, ProfileAlertContext } from '../features/alerts/profileAlert'
import { forgetBrowserPush } from '../features/notifications/browserPush'
import { securityPath } from '../app/navigation'
import styles from './AppLayout.module.css'

export function AppLayout() {
  const session = useSession()
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')
  const [profileAlert, setProfileAlert] = useState<ProfileAlert | null>(null)
  const main = useRef<HTMLElement>(null)
  useEffect(() => main.current?.focus({ preventScroll: true }), [])
  const logout = async () => {
    setSigningOut(true)
    setError('')
    try {
      await forgetBrowserPush()
      await session.signOut()
    }
    catch (failure) { setError(errorText(failure)) }
    finally { setSigningOut(false) }
  }
  return <>
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <header className={styles.topbar}>
      <div className={styles.bar}>
        <Brand />
        <nav aria-label="Account" className={styles.account}>
          <ButtonLink variant="secondary" to={securityPath}><span className={styles.compactLabel}>Security</span> <ShieldCheck size={16} aria-hidden="true" /></ButtonLink>
          <Button variant="secondary" disabled={signingOut} onClick={() => void logout()}>{signingOut ? 'Signing out…' : 'Sign out'} <LogOut size={16} aria-hidden="true" /></Button>
        </nav>
      </div>
    </header>
    <main ref={main} id="main-content" tabIndex={-1} className={styles.content}>
      {error && <Notice tone="danger" role="alert">{error}</Notice>}
      <AlertBar profileAlert={profileAlert} />
      <ProfileAlertContext value={setProfileAlert}><div><Outlet /></div></ProfileAlertContext>
    </main>
  </>
}
