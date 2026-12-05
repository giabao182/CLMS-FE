import { createContext, useContext } from 'react'
import type { OpenAlert } from '../../shared/api/types'

export interface ProfileAlert {
  childId: string
  alert: OpenAlert | null
}

export const ProfileAlertContext = createContext<(next: ProfileAlert | null) => void>(() => undefined)

export const usePublishProfileAlert = () => useContext(ProfileAlertContext)

export function mergeAlerts(polled: OpenAlert[], openProfile: string | null, profile: ProfileAlert | null): OpenAlert[] {
  if (openProfile === null) return polled
  const others = polled.filter((alert) => alert.childId !== openProfile)
  const own = profile?.childId === openProfile ? profile.alert : null
  const merged = own ? [...others, own] : others
  return merged.sort((left, right) => left.childName.localeCompare(right.childName) || left.childId.localeCompare(right.childId))
}
