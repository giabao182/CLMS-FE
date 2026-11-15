import { ArrowRight, Bell, MapPin, Smartphone, Users } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { Card } from '../../components/ui/Card'
import { ButtonLink } from '../../components/ui/Button'

const shortcuts = [
  { title: 'Location tracking', description: 'Open the tracking map and geofence settings.', to: '/tracking', icon: MapPin },
  { title: 'Device linking', description: 'Manage links between children and devices.', to: '/devices', icon: Smartphone },
  { title: 'View alerts', description: 'Distinguish out-of-zone events from monitoring interruptions.', to: '/alerts', icon: Bell },
]

export function DashboardPage() {
  return (
    <>
      <FeaturePlaceholder code="S04" title="Children overview" description="View your children, linked devices and monitoring information in one place."
        icon={Users} emptyTitle="Your family monitoring workspace">
        <p>The list of children and their statuses will appear here. Data has not been loaded; this does not mean your account has no children.</p>
        <ButtonLink to="/tracking">Explore tracking <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
      </FeaturePlaceholder>
      <section aria-labelledby="shortcuts-title" className="section-block">
        <div className="section-heading"><h2 id="shortcuts-title">Quick access</h2><span className="muted">Explore the demo</span></div>
        <div className="shortcut-grid">{shortcuts.map(({ title, description, to, icon: Icon }) => (
          <Card key={to} className="shortcut-card"><Icon size={23} aria-hidden="true" /><h3>{title}</h3><p>{description}</p>
            <ButtonLink to={to} variant="secondary">Open page <ArrowRight size={16} aria-hidden="true" /></ButtonLink>
          </Card>
        ))}</div>
      </section>
    </>
  )
}
