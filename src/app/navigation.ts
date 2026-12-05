import { generatePath, matchPath } from 'react-router'

const pageTitles: Record<string, string> = {
  '/login': 'Sign in',
  '/register': 'Sign up',
  '/dashboard': 'Children overview',
}

export const addChildPath = '/dashboard/children/new'
export const childProfileRoute = '/dashboard/children/:childId'
export const childProfilePath = (id: string) => generatePath(childProfileRoute, { childId: id })

export function pageTitle(pathname: string) {
  if (matchPath(addChildPath, pathname)) return 'Add child'
  if (matchPath(childProfileRoute, pathname)) return 'Child profile'
  return Object.entries(pageTitles).find(([route]) => matchPath(route, pathname))?.[1] ?? 'Page not found'
}
