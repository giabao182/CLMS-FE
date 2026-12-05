import { NavLink, Outlet } from 'react-router'
import { Brand } from '../components/Brand'
import { Card } from '../components/ui/Card'
import styles from './AccountLayout.module.css'

const tabClass = ({ isActive }: { isActive: boolean }) => isActive ? `${styles.tab} ${styles.active}` : styles.tab

export function AccountLayout() {
  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Brand />
      <main id="main-content" tabIndex={-1} className={styles.main}>
        <Card>
          <nav className={styles.tabs} aria-label="Account pages">
            <NavLink to="/login" className={tabClass}>Sign in</NavLink>
            <NavLink to="/register" className={tabClass}>Sign up</NavLink>
          </nav>
          <Outlet />
        </Card>
      </main>
      <p className={`muted ${styles.footer}`}>CLMS · Children’s Location Monitoring System</p>
    </div>
  )
}
