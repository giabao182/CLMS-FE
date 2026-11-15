import { MapPin, Settings2 } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'

export function TrackingPage() {
  return (
    <>
      <FeaturePlaceholder code="S05" title="Tracking map" description="Track the location of devices carried by children and manage permitted areas."
        icon={MapPin} emptyTitle="The tracking map will appear here"
        action={<ButtonLink to="/geofences"><Settings2 size={18} aria-hidden="true" />Geofences</ButtonLink>}>
        <p>The map and location source are not integrated. No coordinates or current location information are available to display.</p>
      </FeaturePlaceholder>
      <Card className="section-block status-reference">
        <h2>Status badge examples</h2>
        <p className="muted">Component examples only. These are not child or device records.</p>
        <div className="status-row"><strong>Monitoring</strong><StatusBadge kind="monitoring" status="ON" /><StatusBadge kind="monitoring" status="OFF" /></div>
        <div className="status-row"><strong>Location</strong><StatusBadge kind="location" status="INSIDE" /><StatusBadge kind="location" status="OUTSIDE" /><StatusBadge kind="location" status="UNKNOWN" /></div>
        <p className="muted">Monitoring can be on while the location is unknown. Turning monitoring off does not mean the device is powered off or disconnected.</p>
      </Card>
    </>
  )
}
