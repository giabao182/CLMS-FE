import { PageHeader } from '../../components/PageHeader'
import { ChildWorkspace } from '../children/ChildWorkspace'

export function TrackingPage() {
  return <>
    <PageHeader code="S05" title="Tracking map" description="Latest reported position and monitoring." />
    <ChildWorkspace page="tracking" />
  </>
}
