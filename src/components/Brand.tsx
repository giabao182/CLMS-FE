import { LocateFixed } from 'lucide-react'
import { Link } from 'react-router'

export function Brand() {
  return (
    <Link to="/dashboard" className="brand" aria-label="CLMS — back to overview">
      <span className="brand-mark"><LocateFixed size={25} aria-hidden="true" /></span>
      <span><strong>CLMS</strong><small>Stay connected. Keep track.</small></span>
    </Link>
  )
}
