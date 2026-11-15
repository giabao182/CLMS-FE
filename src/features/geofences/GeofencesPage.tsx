import { ArrowLeft, Scan } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { ButtonLink } from '../../components/ui/Button'

export function GeofencesPage() {
  return <FeaturePlaceholder code="S06" title="Geofences" description="Configure the permitted areas used for monitoring."
    icon={Scan} emptyTitle="Your geofence workspace"
    action={<ButtonLink to="/tracking" variant="secondary"><ArrowLeft size={18} aria-hidden="true" />Back to tracking</ButtonLink>}>
    <p>Planned support includes circles defined by a center and radius, and closed areas defined by four points. Drawing, validation and saving are not implemented.</p>
  </FeaturePlaceholder>
}
