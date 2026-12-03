import { PageHeader } from '../../components/PageHeader'
import { ChildWorkspace } from '../children/ChildWorkspace'

export function AlertsPage() {
  return <>
    <PageHeader code="S08" title="Alerts" description="The current out-of-area episode for your child." />
    <ChildWorkspace page="alerts" />
  </>
}
