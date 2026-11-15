import { MapPin, Settings2 } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'

export function TrackingPage() {
  return (
    <>
      <FeaturePlaceholder code="S05" title="Bản đồ theo dõi" description="Theo dõi vị trí thiết bị trẻ mang theo và mở thiết lập vùng cho phép."
        icon={MapPin} emptyTitle="Bản đồ sẽ hiển thị tại đây"
        action={<ButtonLink to="/geofences"><Settings2 size={18} aria-hidden="true" />Thiết lập vùng</ButtonLink>}>
        <p>Chưa tích hợp bản đồ hoặc nguồn vị trí. Chưa có tọa độ hay thông tin vị trí hiện tại để hiển thị.</p>
      </FeaturePlaceholder>
      <Card className="section-block status-reference">
        <h2>Minh họa nhãn trạng thái</h2>
        <p className="muted">Mẫu component, không phải dữ liệu của trẻ hoặc thiết bị.</p>
        <div className="status-row"><strong>Giám sát</strong><StatusBadge kind="monitoring" status="ON" /><StatusBadge kind="monitoring" status="OFF" /></div>
        <div className="status-row"><strong>Vị trí</strong><StatusBadge kind="location" status="INSIDE" /><StatusBadge kind="location" status="OUTSIDE" /><StatusBadge kind="location" status="UNKNOWN" /></div>
        <p className="muted">Giám sát có thể đang bật khi vị trí không xác định. Giám sát tắt không đồng nghĩa thiết bị tắt hoặc mất kết nối.</p>
      </Card>
    </>
  )
}
