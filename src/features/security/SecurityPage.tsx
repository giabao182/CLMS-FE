import { PageHeader } from '../../components/PageHeader'
import { TwoStepCard } from './TwoStepCard'

export function SecurityPage() {
  return <>
    <PageHeader title="Security" description="Choose how you sign in to your parent account." />
    <TwoStepCard />
  </>
}
