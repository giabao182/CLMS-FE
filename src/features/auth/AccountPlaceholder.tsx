import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PageHeader } from '../../components/PageHeader'

export function AccountPlaceholder({ mode }: { mode: 'login' | 'register' | 'mfa' }) {
  const content = {
    login: { code: 'S01', title: 'Đăng nhập', description: 'Truy cập không gian quản lý và theo dõi của phụ huynh.' },
    register: { code: 'S02', title: 'Đăng ký', description: 'Tạo tài khoản phụ huynh để bắt đầu sử dụng CLMS.' },
    mfa: { code: 'S03', title: 'Xác thực hai bước', description: 'Bước xác minh bổ sung cho tài khoản phụ huynh.' },
  }[mode]
  return (
    <>
      <PageHeader {...content} />
      <Card className="account-form-preview">
        <p className="muted">Placeholder: các trường bên dưới chỉ minh họa component input, không gửi hoặc lưu dữ liệu. Không nhập thông tin thật.</p>
        {mode === 'register' && <Input label="Tên phụ huynh (demo)" placeholder="Tên hiển thị" autoComplete="off" />}
        {mode !== 'mfa' ? <>
          <Input label="Email (demo)" type="email" placeholder="phuhuynh@example.com" autoComplete="off" />
          <Input label="Mật khẩu (demo)" type="password" autoComplete="off" hint="Chưa có xử lý đăng nhập hoặc lưu mật khẩu." />
        </> : <Input label="Mã xác minh (demo)" inputMode="numeric" autoComplete="off" hint="Chưa gửi, tạo hoặc xác minh mã MFA." />}
        <Button disabled>{content.title} — chưa triển khai</Button>
      </Card>
      <p className="account-demo-link">Khám phá bộ khung mà không cần tài khoản.</p>
      <ButtonLink to="/dashboard" variant="secondary">Mở tổng quan demo</ButtonLink>
    </>
  )
}
