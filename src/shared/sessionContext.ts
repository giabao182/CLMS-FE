import { createContext, useContext } from 'react'
import type { ChildProfile } from './api/types'

export interface Session {
  phase: 'checking' | 'authenticated' | 'anonymous' | 'error'
  children: ChildProfile[]
  refresh: () => Promise<void>
  establish: () => Promise<void>
  syncChild: (profile: ChildProfile) => void
  addChild: (profile: ChildProfile) => Promise<void>
  signOut: () => Promise<void>
}
export const SessionContext = createContext<Session | null>(null)
export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionProvider is required')
  return session
}
