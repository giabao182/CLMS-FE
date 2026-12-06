import { useCallback, useEffect, useState } from 'react'

export function useDeadline(deadline: number | null, onExpire: () => void) {
  useEffect(() => {
    if (deadline === null) return
    const timer = window.setTimeout(onExpire, Math.max(0, deadline - performance.now()))
    const recheck = () => {
      if (!document.hidden && performance.now() >= deadline) onExpire()
    }
    document.addEventListener('visibilitychange', recheck)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [deadline, onExpire])
}

export function useExpired(deadline: number | null): boolean {
  const [expiredDeadline, setExpiredDeadline] = useState<number | null>(null)
  const expire = useCallback(() => setExpiredDeadline(deadline), [deadline])
  useDeadline(deadline, expire)
  return deadline === null || expiredDeadline === deadline
}
