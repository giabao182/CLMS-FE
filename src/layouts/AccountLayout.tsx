import { MapPin, Radio, ShieldCheck } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { Brand } from '../components/Brand'
import { ButtonLink } from '../components/ui/Button'

export function AccountLayout() {
  return (
    <div className="account-shell">
      <a className="skip-link" href="#main-content">Đến nội dung chính</a>
      <aside className="account-intro">
        <Brand />
        <div className="account-message"><span className="eyebrow">DÀNH CHO PHỤ HUYNH</span>
          <h2>Kết nối thiết bị.<br />Dõi theo hành trình.</h2>
          <p>Không gian quản lý thiết bị, vùng cho phép và thông tin giám sát của trẻ.</p>
          <ul className="account-benefits">
            <li><MapPin aria-hidden="true" />Theo dõi vị trí</li>
            <li><ShieldCheck aria-hidden="true" />Thiết lập vùng cho phép</li>
            <li><Radio aria-hidden="true" />Nhận thông tin giám sát</li>
          </ul>
        </div>
        <p className="muted">CLMS · Children’s Location Monitoring System</p>
      </aside>
      <div className="account-panel">
        <div className="account-top"><span className="pill">Bản demo giao diện</span><ButtonLink to="/dashboard" variant="secondary">Xem tổng quan demo</ButtonLink></div>
        <main id="main-content" tabIndex={-1} className="account-content">
          <nav className="account-tabs" aria-label="Các màn hình tài khoản">
            <NavLink to="/login">Đăng nhập</NavLink><NavLink to="/register">Đăng ký</NavLink><NavLink to="/mfa">MFA</NavLink>
          </nav>
          <Outlet />
        </main>
        <footer className="account-footer">Chưa triển khai xác thực hoặc kết nối backend.</footer>
      </div>
    </div>
  )
}
