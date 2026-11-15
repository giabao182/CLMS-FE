import { ArrowRight, Bell, MapPin, Smartphone, Users } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { Card } from '../../components/ui/Card'
import { ButtonLink } from '../../components/ui/Button'

const shortcuts = [
  { title: 'Theo dõi vị trí', description: 'Mở không gian bản đồ và thiết lập vùng.', to: '/tracking', icon: MapPin },
  { title: 'Liên kết thiết bị', description: 'Quản lý liên kết giữa trẻ và thiết bị.', to: '/devices', icon: Smartphone },
  { title: 'Xem cảnh báo', description: 'Phân biệt ra khỏi vùng và gián đoạn giám sát.', to: '/alerts', icon: Bell },
]

export function DashboardPage() {
  return (
    <>
      <FeaturePlaceholder code="S04" title="Tổng quan các trẻ" description="Một nơi để xem các trẻ, thiết bị liên kết và thông tin giám sát."
        icon={Users} emptyTitle="Không gian theo dõi của gia đình">
        <p>Danh sách trẻ và trạng thái sẽ được phát triển tại đây. Hiện chưa tải dữ liệu; đây không phải xác nhận tài khoản chưa có trẻ.</p>
        <ButtonLink to="/tracking">Khám phá màn hình theo dõi <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
      </FeaturePlaceholder>
      <section aria-labelledby="shortcuts-title" className="section-block">
        <div className="section-heading"><h2 id="shortcuts-title">Truy cập nhanh</h2><span className="muted">Khám phá bộ khung</span></div>
        <div className="shortcut-grid">{shortcuts.map(({ title, description, to, icon: Icon }) => (
          <Card key={to} className="shortcut-card"><Icon size={23} aria-hidden="true" /><h3>{title}</h3><p>{description}</p>
            <ButtonLink to={to} variant="secondary">Mở màn hình <ArrowRight size={16} aria-hidden="true" /></ButtonLink>
          </Card>
        ))}</div>
      </section>
    </>
  )
}
