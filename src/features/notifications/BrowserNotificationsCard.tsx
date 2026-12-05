import { useEffect, useState } from 'react'
import { BellOff, BellRing } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Notice } from '../../components/ui/Notice'
import { errorText } from '../../shared/api/client'
import {
  type BrowserPushState, disableBrowserPush, enableBrowserPush, readBrowserPush,
} from './browserPush'
import styles from './BrowserNotificationsCard.module.css'

type CardState = BrowserPushState | 'checking'

const descriptions: Record<CardState, string> = {
  checking: 'Checking this browser…',
  unsupported: 'This browser cannot show notifications. Alerts still show on this website.',
  unavailable: 'Browser notifications are not available right now. Alerts still show on this website.',
  blocked: 'Notifications are blocked for this website in this browser. Alerts still show on this website.',
  off: 'Get a notification in this browser when a child leaves the allowed area, even when this website is closed.',
  on: 'Notifications are on for this browser. Each out-of-area alert stays on screen until you close it.',
}

const failureText = (failure: unknown) =>
  failure instanceof DOMException ? 'Notifications could not be turned on in this browser. Please try again.' : errorText(failure)

export function BrowserNotificationsCard() {
  const [state, setState] = useState<CardState>('checking')
  const [busy, setBusy] = useState<'on' | 'off' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    readBrowserPush(controller.signal)
      .then((next) => { if (!controller.signal.aborted) setState(next) })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return
        setState('off')
        setError(failureText(failure))
      })
    return () => controller.abort()
  }, [])

  const change = async (direction: 'on' | 'off') => {
    setBusy(direction)
    setError('')
    try { setState(await (direction === 'on' ? enableBrowserPush() : disableBrowserPush())) }
    catch (failure) { setError(failureText(failure)) }
    finally { setBusy(null) }
  }

  return <Card className={styles.card}>
    <h2>Browser notifications</h2>
    <p role="status">{descriptions[state]}</p>
    {state === 'blocked' && <Notice tone="warning" title="Allow notifications">
      <p>Open the site settings from the icon next to the address bar, set Notifications to Allow, then reload this page.</p>
    </Notice>}
    {error && <Notice tone="danger" role="alert">{error}</Notice>}
    {state === 'off' && <Button disabled={busy !== null} onClick={() => void change('on')}>
      {busy === 'on' ? 'Turning on…' : 'Turn on notifications'} <BellRing size={16} aria-hidden="true" />
    </Button>}
    {state === 'on' && <Button variant="secondary" disabled={busy !== null} onClick={() => void change('off')}>
      {busy === 'off' ? 'Turning off…' : 'Turn off notifications'} <BellOff size={16} aria-hidden="true" />
    </Button>}
  </Card>
}
