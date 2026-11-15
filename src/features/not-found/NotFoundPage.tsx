import { SearchX } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { ButtonLink } from '../../components/ui/Button'

export function NotFoundPage() {
  return <FeaturePlaceholder code="404" title="Page not found" description="This page does not exist in CLMS."
    icon={SearchX} emptyTitle="Return to your workspace">
    <p>Use the main navigation or return to the overview.</p>
    <ButtonLink to="/dashboard">Back to overview</ButtonLink>
  </FeaturePlaceholder>
}
