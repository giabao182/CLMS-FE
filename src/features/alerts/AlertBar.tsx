import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { childProfilePath } from '../../app/navigation'
import { api } from '../../shared/api/client'
import { useRefreshLoop } from '../../shared/useRefreshLoop'
import { type AlertRead, maxAlertReadAge, visibleAlerts } from './openAlerts'
import { mergeAlerts, type ProfileAlert } from './profileAlert'
import { OutOfAreaBanner } from './OutOfAreaBanner'
import styles from './AlertBar.module.css'

const offsetProperty = '--alert-bar-offset'

function useOpenAlerts() {
  const [read, setRead] = useState<AlertRead | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const load = useCallback(async (signal: AbortSignal) => {
    const alerts = await api.alerts(signal).catch((failure: unknown) => {
      setRead(null)
      throw failure
    })
    if (signal.aborted) return
    const readAt = Date.now()
    setRead({ alerts, readAt })
    setNow(readAt)
  }, [])
  const clear = useCallback(() => setRead(null), [])
  useRefreshLoop({ enabled: true, read: load, onUnavailable: clear, onFailure: clear })
  useEffect(() => {
    if (!read) return
    const timer = window.setTimeout(() => setNow(Date.now()), maxAlertReadAge + 1)
    return () => window.clearTimeout(timer)
  }, [read])
  return visibleAlerts(read, now)
}

export function AlertBar({ profileAlert }: { profileAlert: ProfileAlert | null }) {
  const alerts = mergeAlerts(useOpenAlerts(), profileAlert)
  const { pathname } = useLocation()
  const bar = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const root = document.documentElement
    const node = bar.current
    if (!node) {
      root.style.removeProperty(offsetProperty)
      return
    }
    const observer = new ResizeObserver(() => root.style.setProperty(offsetProperty, `${node.offsetHeight}px`))
    observer.observe(node)
    return () => {
      observer.disconnect()
      root.style.removeProperty(offsetProperty)
    }
  }, [alerts.length])

  if (alerts.length === 0) return null
  return <section ref={bar} aria-label="Out-of-area alerts" className={styles.bar}>
    {alerts.map((alert) => {
      const profile = childProfilePath(alert.childId)
      return <OutOfAreaBanner key={alert.id} alert={alert}
        action={pathname === profile ? undefined : <ButtonLink to={profile} variant="secondary">View profile</ButtonLink>} />
    })}
  </section>
}
