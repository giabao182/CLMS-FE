import { useRef, useState, type SubmitEvent } from 'react'
import { ArrowRight, RotateCcw, UserPlus } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { AccountSwitch, AuthForm, Checkbox, DemoNote, DemoOutcome, SimulatedError, SimulatedResult, SubmitButton } from './AuthDemo'
import { emailError, firstInvalidField, focusFormField, useSimulatedDelay } from './authForm'

type Fields = { name: string; email: string; password: string; confirmPassword: string }
type FieldErrors = Partial<Record<keyof Fields, string>>
type Outcome = 'success' | 'error'
type Status = 'idle' | 'submitting' | 'simulated'

const FIELD_ORDER = ['name', 'email', 'password', 'confirmPassword'] as const
const EMPTY_FIELDS: Fields = { name: '', email: '', password: '', confirmPassword: '' }
const OUTCOMES: ReadonlyArray<{ value: Outcome; label: string }> = [
  { value: 'success', label: 'Simulate success' },
  { value: 'error', label: 'Simulate sign-up error' },
]

// Basic input checks only. Password rules (length, strength) are deliberately not applied:
// the password policy has not been decided yet.
function validate({ name, email, password, confirmPassword }: Fields): FieldErrors {
  return {
    name: name.trim() ? undefined : 'Enter your name.',
    email: emailError(email),
    password: password ? undefined : 'Enter a password.',
    confirmPassword: !confirmPassword ? 'Re-enter your password.'
      : confirmPassword !== password ? 'Passwords do not match.' : undefined,
  }
}

export function RegisterPage() {
  const formRef = useRef<HTMLFormElement>(null)
  const runAfterDelay = useSimulatedDelay()
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitted, setSubmitted] = useState(false)
  const [showPasswords, setShowPasswords] = useState(false)
  const [status, setStatus] = useState<Status>('idle')
  const [simulatedError, setSimulatedError] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>('success')

  const focusField = (name: keyof Fields) => focusFormField(formRef.current, name)

  const updateField = (name: keyof Fields, value: string) => {
    const next = { ...fields, [name]: value }
    setFields(next)
    if (submitted) setErrors(validate(next))
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (status !== 'idle') return
    setSubmitted(true)
    setSimulatedError(false)
    const nextErrors = validate(fields)
    setErrors(nextErrors)
    const firstInvalid = firstInvalidField(FIELD_ORDER, nextErrors)
    if (firstInvalid) {
      focusField(firstInvalid)
      return
    }
    setStatus('submitting')
    runAfterDelay(() => {
      setSubmitted(false)
      if (outcome === 'success') {
        // Drop the typed values; the demo never keeps a password after the simulated step.
        setFields(EMPTY_FIELDS)
        setShowPasswords(false)
        setStatus('simulated')
        return
      }
      setStatus('idle')
      setFields((current) => ({ ...current, password: '', confirmPassword: '' }))
      setSimulatedError(true)
      focusField('password')
    })
  }

  const resetDemo = () => {
    setStatus('idle')
    setErrors({})
    setSimulatedError(false)
    window.setTimeout(() => focusField('name'))
  }

  const submitting = status === 'submitting'
  const passwordType = showPasswords ? 'text' : 'password'

  return (
    <>
      <PageHeader code="S02" title="Sign up" description="Create a parent account to get started with CLMS." />

      <DemoNote>Demo only: sign-up is not implemented. No account is created and details are not sent or stored. Do not enter real personal information.</DemoNote>

      {status === 'simulated' ? (
        <SimulatedResult title="Sign-up simulated — no account was created" actions={<>
          <ButtonLink to="/login">Go to sign in <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
          <Button variant="secondary" onClick={resetDemo}><RotateCcw size={16} aria-hidden="true" />Back to sign-up form</Button>
        </>}>
          No details were sent or stored, and you cannot sign in with them. The sign-in screen is also an interface demo.
        </SimulatedResult>
      ) : (
        <AuthForm ref={formRef} onSubmit={handleSubmit} aria-busy={submitting}>
          {simulatedError && (
            <SimulatedError title="We couldn’t create your account." detail="Check your details and try again."
              note="Simulated demo response — no details were sent." />
          )}

          <Input label="Your name" name="name" placeholder="Display name" hint="Shown in your parent workspace."
            autoComplete="off" value={fields.name} error={errors.name} readOnly={submitting}
            onChange={(event) => updateField('name', event.target.value)} />

          <Input label="Email" name="email" type="email" inputMode="email" placeholder="parent@example.com"
            autoComplete="off" spellCheck={false} value={fields.email} error={errors.email} readOnly={submitting}
            onChange={(event) => updateField('email', event.target.value)} />

          <Input label="Password" name="password" type={passwordType} autoComplete="off"
            hint="Password requirements have not been decided for this demo."
            value={fields.password} error={errors.password} readOnly={submitting}
            onChange={(event) => updateField('password', event.target.value)} />

          <Input label="Confirm password" name="confirmPassword" type={passwordType} autoComplete="off"
            value={fields.confirmPassword} error={errors.confirmPassword} readOnly={submitting}
            onChange={(event) => updateField('confirmPassword', event.target.value)} />

          <Checkbox label="Show passwords" checked={showPasswords} disabled={submitting} onChange={setShowPasswords} />

          <SubmitButton submitting={submitting} icon={UserPlus} label="Create account" busyLabel="Simulating sign-up…"
            busyAnnouncement="Simulating sign-up. No data is sent." />

          <DemoOutcome name="register-demo-outcome" value={outcome} options={OUTCOMES} disabled={submitting} onChange={setOutcome} />
        </AuthForm>
      )}

      <AccountSwitch prompt="Already have an account?" to="/login" label="Sign in" />
    </>
  )
}
