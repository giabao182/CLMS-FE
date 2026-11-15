import { Smartphone } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'

export function DevicesPage() {
  return <FeaturePlaceholder code="S07" title="Liên kết thiết bị" description="Quản lý việc liên kết thiết bị theo dõi với từng trẻ."
    icon={Smartphone} emptyTitle="Thiết bị và liên kết sẽ hiển thị tại đây">
    <p>Danh sách và thao tác liên kết đang chờ triển khai. Chưa kết nối thiết bị thật hoặc dịch vụ quản lý thiết bị.</p>
  </FeaturePlaceholder>
}
