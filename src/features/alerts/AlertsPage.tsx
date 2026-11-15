import { Bell } from 'lucide-react'
import { FeaturePlaceholder } from '../../components/FeaturePlaceholder'
import { Card } from '../../components/ui/Card'

export function AlertsPage() {
  return <>
    <FeaturePlaceholder code="S08" title="Alerts" description="Review out-of-zone events and monitoring interruptions."
      icon={Bell} emptyTitle="The alert center will appear here">
      <p>Alerts have not been loaded or generated. This page does not confirm the actual monitoring status.</p>
    </FeaturePlaceholder>
    <section className="section-block" aria-labelledby="alert-types-title">
      <h2 id="alert-types-title">Planned alert types</h2>
      <div className="alert-grid">
        <Card><h3>Out of zone</h3><p>A valid location is outside the permitted area while monitoring is on.</p></Card>
        <Card><h3>Monitoring interruption</h3><p>No reliable location is available to determine whether the device is inside or outside the permitted area.</p></Card>
      </div>
    </section>
  </>
}
