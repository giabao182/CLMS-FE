import { PageHeader } from '../../components/PageHeader'
import { ChildWorkspace } from '../children/ChildWorkspace'

export function DevicesPage() {
  return <>
    <PageHeader code="S07" title="Device linking" description="Manage child details and pair a prepared device." />
    <ChildWorkspace page="devices" />
  </>
}
