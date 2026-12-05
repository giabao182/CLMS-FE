import { createContext, useContext } from 'react'
import type { OpenAlert } from '../../shared/api/types'

export interface ProfileAlert {
  childId: string
  alert: OpenAlert | null
}

export const ProfileAlertContext = createContext<(next: ProfileAlert | null) => void>(() => undefined)

export const usePublishProfileAlert = () => useContext(ProfileAlertContext)

export function mergeAlerts(polled: OpenAlert[], profile: ProfileAlert | null): OpenAlert[] {
  if (!profile) return polled
  const others = polled.filter((alert) => alert.childId !== profile.childId)
  const merged = profile.alert ? [...others, profile.alert] : others
  return merged.sort((left, right) => left.childName.localeCompare(right.childName) || left.childId.localeCompare(right.childId))
}
