import { LayoutDashboard } from 'lucide-react'

export const navigation = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
]

const pageTitles: Record<string, string> = {
  '/login': 'Sign in',
  '/register': 'Sign up',
  '/dashboard': 'Children overview',
}

export const childProfilePath = (id: string) => `/dashboard/children/${encodeURIComponent(id)}`

export function pageTitle(pathname: string) {
  if (/^\/dashboard\/children\/[^/]+\/?$/.test(pathname)) return 'Child profile'
  return pageTitles[pathname] ?? 'Page not found'
}
