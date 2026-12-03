import { ButtonLink } from '../../components/ui/Button'

export function MfaPage() {
  return <>
    <h1>Two-step verification</h1>
    <p>Two-step verification is not available in Demo 1.</p>
    <ButtonLink to="/login">Sign in</ButtonLink>
  </>
}
