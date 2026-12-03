import { useEffect, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Brand } from '../components/Brand'
import { Button } from '../components/ui/Button'
import { useSession } from '../shared/sessionContext'
import { errorText } from '../shared/api/client'
import { navigation, pageTitles } from '../app/navigation'

export function AppLayout() {
  const { pathname } = useLocation()
  const session = useSession()
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')
  const main = useRef<HTMLElement>(null)
  useEffect(() => main.current?.focus({ preventScroll: true }), [])
  const logout = async () => {
    setSigningOut(true)
    setError('')
    try { await session.signOut() }
    catch (failure) { setError(errorText(failure)) }
    finally { setSigningOut(false) }
  }
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar">
        <Brand />
        <p className="nav-caption">PARENT WORKSPACE</p>
        <nav aria-label="Main navigation" className="main-nav">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) =>
              `nav-link${isActive || (to === '/tracking' && pathname === '/geofences') ? ' nav-link--active' : ''}`}>
              <Icon size={20} aria-hidden="true" /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-note">
          <strong>Demo 1</strong><p>Parent workspace</p>
        </div>
        <div className="sidebar-footer">Children’s Location<br />Monitoring System</div>
      </aside>
      <div className="app-body">
        <header className="app-header">
          <span className="breadcrumb">Parent workspace <span aria-hidden="true">/</span> <strong>{pageTitles[pathname] ?? 'Page not found'}</strong></span>
          <Button variant="secondary" disabled={signingOut} onClick={() => void logout()}>{signingOut ? 'Signing out…' : 'Sign out'} <LogOut size={16} aria-hidden="true" /></Button>
        </header>
        <main ref={main} id="main-content" tabIndex={-1} className="app-content">
          {error && <p role="alert" className="field-error">{error}</p>}
          <Outlet />
        </main>
        <footer className="app-footer">CLMS · CNPMNC <span>Shared foundation / Assignment 3</span></footer>
      </div>
    </div>
  )
}
