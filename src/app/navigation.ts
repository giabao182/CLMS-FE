import { Bell, LayoutDashboard, MapPin, Smartphone } from 'lucide-react'

export const navigation = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/tracking', label: 'Tracking', icon: MapPin },
  { to: '/devices', label: 'Devices', icon: Smartphone },
  { to: '/alerts', label: 'Alerts', icon: Bell },
]

export const pageTitles: Record<string, string> = {
  '/login': 'Sign in', '/register': 'Sign up', '/mfa': 'Two-step verification',
  '/dashboard': 'Children overview', '/tracking': 'Tracking map',
  '/geofences': 'Geofences', '/devices': 'Device linking', '/alerts': 'Alerts',
}
