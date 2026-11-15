import { ArrowLeft, Scan } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { ButtonLink } from '../../components/ui/Button'

export function GeofencesPage() {
  return <FeaturePlaceholder code="S06" title="Thiết lập vùng" description="Thiết lập vùng cho phép áp dụng cho việc giám sát."
    icon={Scan} emptyTitle="Không gian thiết lập vùng"
    action={<ButtonLink to="/tracking" variant="secondary"><ArrowLeft size={18} aria-hidden="true" />Về theo dõi</ButtonLink>}>
    <p>Dự kiến hỗ trợ vùng hình tròn bằng tâm và bán kính, hoặc vùng khép kín từ bốn điểm. Chưa có thao tác vẽ, kiểm tra hoặc lưu vùng.</p>
  </FeaturePlaceholder>
}
