import { LocateFixed } from 'lucide-react'
import { Link } from 'react-router'
import styles from './Brand.module.css'

export function Brand() {
  return (
    <Link to="/dashboard" className={styles.brand} aria-label="CLMS — back to overview">
      <span className={styles.mark}><LocateFixed size={22} aria-hidden="true" /></span>
      <span><strong className={styles.name}>CLMS</strong><small className={styles.tagline}>Stay connected. Keep track.</small></span>
    </Link>
  )
}
