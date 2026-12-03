import { PageHeader } from '../../components/PageHeader'
import { ChildWorkspace } from '../children/ChildWorkspace'

export function GeofencesPage() {
  return <>
    <PageHeader code="S06" title="Geofences" description="Define the permitted area for your child." />
    <ChildWorkspace page="geofences" />
  </>
}
