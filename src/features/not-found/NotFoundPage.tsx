import { SearchX } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { ButtonLink } from '../../components/ui/Button'

export function NotFoundPage() {
  return <FeaturePlaceholder code="404" title="Không tìm thấy trang" description="Đường dẫn này không tồn tại trong CLMS."
    icon={SearchX} emptyTitle="Hãy quay lại không gian của bạn">
    <p>Bạn có thể dùng điều hướng chính hoặc trở về màn hình tổng quan.</p>
    <ButtonLink to="/dashboard">Về tổng quan</ButtonLink>
  </FeaturePlaceholder>
}
