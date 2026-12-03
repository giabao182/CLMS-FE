import { NavLink, Outlet } from 'react-router'
import { Brand } from '../components/Brand'

export function AccountLayout() {
  return (
    <div className="account-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="account-intro">
        <Brand />
        <div className="account-message">
          <h2>Parent workspace</h2>
          <p>Sign in to view and manage your child profiles.</p>
        </div>
        <p className="muted">CLMS · Children’s Location Monitoring System</p>
      </aside>
      <div className="account-panel">
        <main id="main-content" tabIndex={-1} className="account-content">
          <nav className="account-tabs" aria-label="Account pages">
            <NavLink to="/login">Sign in</NavLink><NavLink to="/register">Sign up</NavLink>
          </nav>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
