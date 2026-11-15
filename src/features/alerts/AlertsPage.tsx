import { Bell } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { Card } from '../../components/ui/Card'

export function AlertsPage() {
  return <>
    <FeaturePlaceholder code="S08" title="Cảnh báo" description="Theo dõi sự kiện ra khỏi vùng và gián đoạn giám sát."
      icon={Bell} emptyTitle="Trung tâm cảnh báo sẽ hiển thị tại đây">
      <p>Chưa tải hoặc phát sinh cảnh báo. Màn hình này chưa xác nhận tình trạng giám sát thực tế.</p>
    </FeaturePlaceholder>
    <section className="section-block" aria-labelledby="alert-types-title">
      <h2 id="alert-types-title">Hai loại cảnh báo dự kiến</h2>
      <div className="alert-grid">
        <Card><h3>Ra khỏi vùng</h3><p>Vị trí hợp lệ ở ngoài vùng trong khi giám sát đang bật.</p></Card>
        <Card><h3>Gián đoạn giám sát</h3><p>Không có vị trí đáng tin để xác định tình trạng trong hoặc ngoài vùng.</p></Card>
      </div>
    </section>
  </>
}
