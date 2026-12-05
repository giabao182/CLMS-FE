import { PageHeader } from '../../components/PageHeader'
import { ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'

export function NotFoundPage() {
  return <>
    <PageHeader title="Page not found" description="This page does not exist in CLMS." />
    <Card>
      <p>Return to the overview to see your child profiles.</p>
      <ButtonLink to="/dashboard">Back to overview</ButtonLink>
    </Card>
  </>
}
