import { useCallback, useEffect, useRef } from 'react'

// Shared helpers for the auth demo screens (S01–S03). Frontend checks only:
// they never replace backend authentication, and no password policy is applied (not yet decided).

/** UI-only delay before showing a simulated outcome. No request is sent and nothing is stored. */
export const SIMULATED_DELAY_MS = 900

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function emailError(email: string): string | undefined {
  const trimmed = email.trim()
  if (!trimmed) return 'Enter your email address.'
  if (!EMAIL_PATTERN.test(trimmed)) return 'Enter an email address in the format name@example.com.'
  return undefined
}

/** Returns the first field (in visual order) that has an error. */
export function firstInvalidField<K extends string>(order: readonly K[], errors: Partial<Record<K, string>>) {
  return order.find((name) => errors[name])
}

export function focusFormField(form: HTMLFormElement | null, name: string) {
  const element = form?.elements.namedItem(name)
  if (element instanceof HTMLInputElement) element.focus()
}

/** Runs a callback after the simulated delay; the pending timer is cleared on unmount. */
export function useSimulatedDelay() {
  const timerRef = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timerRef.current), [])
  return useCallback((callback: () => void) => {
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(callback, SIMULATED_DELAY_MS)
  }, [])
}
