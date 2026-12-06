import { useState } from 'react'
import { useSession } from '../../shared/sessionContext'
import { errorText } from '../../shared/api/client'
import { PageHeader } from '../../components/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { addChildPath, childProfilePath } from '../../app/navigation'
import { BrowserNotificationsCard } from '../notifications/BrowserNotificationsCard'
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
    <PageHeader title="Children overview" description="Open a child profile to pair a device and view its reported location."
        action={<div className={styles.actions}>
          <ButtonLink to={addChildPath}>Add child</ButtonLink>
          <Button variant="secondary" disabled={busy} onClick={() => void refresh()}>{busy ? 'Refreshing…' : 'Refresh profiles'}</Button>
        </div>} />
    {error && <Notice tone="danger" role="alert" className={styles.notice}>{error}</Notice>}
    <div className={styles.stack}>
      {session.children.length === 0 ? <Card className={styles.empty}><h2>No child profiles</h2><p>Your account has no child profiles yet.</p>
          <ButtonLink to={addChildPath}>Add child</ButtonLink></Card>
        : <section aria-label="Your children" className={styles.grid}>{session.children.map((child) => <Card key={child.id} className={styles.child}>
          <h2 className={styles.profileName}>{child.displayName}</h2>
          <ButtonLink to={childProfilePath(child.id)}>Open profile</ButtonLink>
        </Card>)}</section>}
      <BrowserNotificationsCard />
    </div>
  </>
}
