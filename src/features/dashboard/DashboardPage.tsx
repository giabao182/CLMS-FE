import { useState } from 'react'
import { useSession } from '../../shared/sessionContext'
import { errorText } from '../../shared/api/client'
import { PageHeader } from '../../components/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button, ButtonLink } from '../../components/ui/Button'
import { childProfilePath } from '../../app/navigation'
import styles from './DashboardPage.module.css'

export function DashboardPage() {
  const session = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const refresh = async () => {
    setBusy(true)
    setError('')
    try { await session.refresh() }
    catch (failure) {
      if (!(failure instanceof DOMException && failure.name === 'AbortError')) setError(errorText(failure))
    }
    finally { setBusy(false) }
  }
  return <>
      <PageHeader code="S04" title="Children overview" description="Open a child profile to pair a device and view its reported location."
        action={<Button variant="secondary" disabled={busy} onClick={() => void refresh()}>{busy ? 'Refreshing…' : 'Refresh profiles'}</Button>} />
    {error && <p role="alert" className="field-error">{error}</p>}
    {session.children.length === 0 ? <Card><h2>No child profiles</h2><p>Ask the demo team to prepare profiles for this account.</p></Card>
      : <section aria-label="Your children" className="shortcut-grid">{session.children.map((child) => <Card key={child.id}>
        <h2 className={styles.profileName}>{child.displayName}</h2>
        <div className="status-row"><ButtonLink to={childProfilePath(child.id)}>Open profile</ButtonLink></div>
      </Card>)}</section>}
  </>
}
