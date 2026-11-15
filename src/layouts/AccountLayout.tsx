import { MapPin, Radio, ShieldCheck } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { Brand } from '../components/Brand'
import { ButtonLink } from '../components/ui/Button'

export function AccountLayout() {
  return (
    <div className="account-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="account-intro">
        <Brand />
        <div className="account-message"><span className="eyebrow">FOR PARENTS</span>
          <h2>Connect devices.<br />Follow their journey.</h2>
          <p>A workspace for managing devices, permitted areas and monitoring information for your children.</p>
          <ul className="account-benefits">
            <li><MapPin aria-hidden="true" />Location tracking</li>
            <li><ShieldCheck aria-hidden="true" />Set up geofences</li>
            <li><Radio aria-hidden="true" />Receive monitoring updates</li>
          </ul>
        </div>
        <p className="muted">CLMS · Children’s Location Monitoring System</p>
      </aside>
      <div className="account-panel">
        <div className="account-top"><span className="pill">Interface demo</span><ButtonLink to="/dashboard" variant="secondary">View demo overview</ButtonLink></div>
        <main id="main-content" tabIndex={-1} className="account-content">
          <nav className="account-tabs" aria-label="Account pages">
            <NavLink to="/login">Sign in</NavLink><NavLink to="/register">Sign up</NavLink><NavLink to="/mfa">MFA</NavLink>
          </nav>
          <Outlet />
        </main>
        <footer className="account-footer">Authentication and backend integration are not implemented.</footer>
      </div>
    </div>
  )
}
