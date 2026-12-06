import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { matchPath, useLocation } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { childProfilePath, childProfileRoute } from '../../app/navigation'
import { api } from '../../shared/api/client'
import { useDeadline } from '../../shared/useExpired'
import { useRefreshLoop } from '../../shared/useRefreshLoop'
import { type ExpiringAlert, visibleAlerts } from './openAlerts'
import { mergeAlerts, type ProfileAlert } from './profileAlert'
import { OutOfAreaBanner } from './OutOfAreaBanner'
import styles from './AlertBar.module.css'

const offsetProperty = '--alert-bar-offset'

function useOpenAlerts() {
  const [read, setRead] = useState<ExpiringAlert[] | null>(null)
  const [now, setNow] = useState(() => performance.now())
  const load = useCallback(async (signal: AbortSignal) => {
    const alerts = await api.alerts(signal).catch((failure: unknown) => {
      setRead(null)
      throw failure
    })
    if (signal.aborted) return
    setRead(alerts)
    setNow(performance.now())
  }, [])
  const clear = useCallback(() => setRead(null), [])
  useRefreshLoop({ enabled: true, read: load, onUnavailable: clear, onFailure: clear })
  const visible = visibleAlerts(read, now)
  const nextDeadline = visible.reduce<number | null>(
    (earliest, { deadline }) => deadline === null || (earliest !== null && earliest <= deadline) ? earliest : deadline, null)
  const tick = useCallback(() => setNow(performance.now()), [])
  useDeadline(nextDeadline, tick)
  return visible
}

export function AlertBar({ profileAlert }: { profileAlert: ProfileAlert | null }) {
  const polled = useOpenAlerts()
  const { pathname } = useLocation()
  const openProfile = matchPath(childProfileRoute, pathname)?.params.childId ?? null
  const alerts = mergeAlerts(polled, openProfile, profileAlert)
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
        action={alert.childId === openProfile ? undefined : <ButtonLink to={profile} variant="secondary">View profile</ButtonLink>} />
    })}
  </section>
}
