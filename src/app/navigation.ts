import { LayoutDashboard } from 'lucide-react'
import { generatePath, matchPath } from 'react-router'

export const navigation = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
]

const pageTitles: Record<string, string> = {
  '/login': 'Sign in',
  '/register': 'Sign up',
  '/dashboard': 'Children overview',
}

export const childProfileRoute = '/dashboard/children/:childId'
export const childProfilePath = (id: string) => generatePath(childProfileRoute, { childId: id })

export function pageTitle(pathname: string) {
  if (matchPath(childProfileRoute, pathname)) return 'Child profile'
  return Object.entries(pageTitles).find(([route]) => matchPath(route, pathname))?.[1] ?? 'Page not found'
}
