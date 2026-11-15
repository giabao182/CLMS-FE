import { ArrowUpRight, FlaskConical } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Brand } from '../components/Brand'
import { ButtonLink } from '../components/ui/Button'
import { navigation, pageTitles } from '../app/navigation'

export function AppLayout() {
  const { pathname } = useLocation()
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
        <div className="sidebar-note"><FlaskConical size={20} aria-hidden="true" />
          <strong>Demo version</strong><p>Interface foundation for Assignment 3.</p>
        </div>
        <div className="sidebar-footer">Children’s Location<br />Monitoring System</div>
      </aside>
      <div className="app-body">
        <header className="app-header">
          <span className="breadcrumb">Parent workspace <span aria-hidden="true">/</span> <strong>{pageTitles[pathname] ?? 'Page not found'}</strong></span>
          <ButtonLink to="/login" variant="secondary">Account <ArrowUpRight size={16} aria-hidden="true" /></ButtonLink>
        </header>
        <main id="main-content" tabIndex={-1} className="app-content">
          <div className="demo-notice"><FlaskConical size={18} aria-hidden="true" /><p><strong>Demo mode.</strong> Devices, location data and authentication services are not connected.</p></div>
          <Outlet />
        </main>
        <footer className="app-footer">CLMS · CNPMNC <span>Shared foundation / Assignment 3</span></footer>
      </div>
    </div>
  )
}
