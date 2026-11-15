import { Bell, LayoutDashboard, MapPin, Smartphone } from 'lucide-react'

export const navigation = [
  { to: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { to: '/tracking', label: 'Theo dõi', icon: MapPin },
  { to: '/devices', label: 'Thiết bị', icon: Smartphone },
  { to: '/alerts', label: 'Cảnh báo', icon: Bell },
]

export const pageTitles: Record<string, string> = {
  '/login': 'Đăng nhập', '/register': 'Đăng ký', '/mfa': 'Xác thực hai bước',
  '/dashboard': 'Tổng quan các trẻ', '/tracking': 'Bản đồ theo dõi',
  '/geofences': 'Thiết lập vùng', '/devices': 'Liên kết thiết bị', '/alerts': 'Cảnh báo',
}
