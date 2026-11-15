import { Smartphone } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'

export function DevicesPage() {
  return <FeaturePlaceholder code="S07" title="Device linking" description="Manage links between tracking devices and children."
    icon={Smartphone} emptyTitle="Devices and links will appear here">
    <p>Device lists and linking actions are not implemented. No real devices or device management services are connected.</p>
  </FeaturePlaceholder>
}
