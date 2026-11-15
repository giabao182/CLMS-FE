import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PageHeader } from '../../components/PageHeader'

export function AccountPlaceholder({ mode }: { mode: 'login' | 'register' | 'mfa' }) {
  const content = {
    login: { code: 'S01', title: 'Sign in', description: 'Access your parent workspace to manage devices and monitoring.' },
    register: { code: 'S02', title: 'Sign up', description: 'Create a parent account to get started with CLMS.' },
    mfa: { code: 'S03', title: 'Two-step verification', description: 'An additional verification step for your parent account.' },
  }[mode]
  return (
    <>
      <PageHeader {...content} />
      <Card className="account-form-preview">
        <p className="muted">Placeholder: these fields demonstrate input components only. No data is sent or stored. Do not enter real information.</p>
        {mode === 'register' && <Input label="Parent name (demo)" placeholder="Display name" autoComplete="off" />}
        {mode !== 'mfa' ? <>
          <Input label="Email (demo)" type="email" placeholder="parent@example.com" autoComplete="off" />
          <Input label="Password (demo)" type="password" autoComplete="off" hint="Sign-in handling and password storage are not implemented." />
        </> : <Input label="Verification code (demo)" inputMode="numeric" autoComplete="off" hint="MFA code generation, delivery and verification are not implemented." />}
        <Button disabled>{content.title} — not implemented</Button>
      </Card>
      <p className="account-demo-link">Explore the demo without an account.</p>
      <ButtonLink to="/dashboard" variant="secondary">Open demo overview</ButtonLink>
    </>
  )
}
