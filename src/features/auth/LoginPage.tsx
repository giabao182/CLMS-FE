import { useRef, useState, type SubmitEvent } from 'react'
import { ArrowRight, LogIn, RotateCcw } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { AccountSwitch, AuthForm, Checkbox, DemoNote, DemoOutcome, SimulatedError, SimulatedResult, SubmitButton } from './AuthDemo'
import { emailError, firstInvalidField, focusFormField, useSimulatedDelay } from './authForm'
import shared from './AuthDemo.module.css'
import styles from './LoginPage.module.css'

type Fields = { email: string; password: string }
type FieldErrors = Partial<Record<keyof Fields, string>>
type Outcome = 'success' | 'invalid'
type Status = 'idle' | 'submitting' | 'simulated'

const FIELD_ORDER = ['email', 'password'] as const
const EMPTY_FIELDS: Fields = { email: '', password: '' }
const OUTCOMES: ReadonlyArray<{ value: Outcome; label: string }> = [
  { value: 'success', label: 'Simulate success (then preview two-step verification)' },
  { value: 'invalid', label: 'Simulate incorrect email or password' },
]

// Basic input checks only. No password policy is applied here (not yet decided).
function validate({ email, password }: Fields): FieldErrors {
  return { email: emailError(email), password: password ? undefined : 'Enter your password.' }
}

export function LoginPage() {
  const formRef = useRef<HTMLFormElement>(null)
  const runAfterDelay = useSimulatedDelay()
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitted, setSubmitted] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [status, setStatus] = useState<Status>('idle')
  const [simulatedError, setSimulatedError] = useState(false)
  const [showRecovery, setShowRecovery] = useState(false)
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
        setShowPassword(false)
        setStatus('simulated')
        return
      }
      setStatus('idle')
      setFields((current) => ({ ...current, password: '' }))
      setSimulatedError(true)
      focusField('password')
    })
  }

  const resetDemo = () => {
    setStatus('idle')
    setErrors({})
    setSimulatedError(false)
    window.setTimeout(() => focusField('email'))
  }

  const submitting = status === 'submitting'

  return (
    <>
      <PageHeader code="S01" title="Sign in" description="Access your parent workspace to manage devices and monitoring." />

      <DemoNote>Demo only: sign-in is not implemented. Details are not sent, checked or stored. Do not enter a real email or password.</DemoNote>

      {status === 'simulated' ? (
        <SimulatedResult title="Sign-in simulated — you are not signed in" actions={<>
          <ButtonLink to="/mfa">Preview two-step verification <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
          <Button variant="secondary" onClick={resetDemo}><RotateCcw size={16} aria-hidden="true" />Back to sign-in form</Button>
        </>}>
          No credentials were checked and no session was created. The next step only previews the two-step verification screen.
        </SimulatedResult>
      ) : (
        <AuthForm ref={formRef} onSubmit={handleSubmit} aria-busy={submitting}>
          {simulatedError && (
            <SimulatedError title="The email or password is incorrect." detail="Check your details and try again."
              note="Simulated demo response — no credentials were checked." />
          )}

          <Input label="Email" name="email" type="email" inputMode="email" placeholder="parent@example.com"
            autoComplete="off" spellCheck={false} value={fields.email} error={errors.email} readOnly={submitting}
            onChange={(event) => updateField('email', event.target.value)} />

          <div className={styles.passwordGroup}>
            <Input label="Password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="off"
              value={fields.password} error={errors.password} readOnly={submitting}
              onChange={(event) => updateField('password', event.target.value)} />
            <div className={styles.passwordRow}>
              <Checkbox label="Show password" checked={showPassword} disabled={submitting} onChange={setShowPassword} />
              <button type="button" className={shared.textButton} aria-expanded={showRecovery}
                aria-controls="password-recovery-note" onClick={() => setShowRecovery((open) => !open)}>
                Forgot password?
              </button>
            </div>
            {showRecovery && (
              <p id="password-recovery-note" className={shared.inlineNote}>
                Password recovery is not implemented in this demo.
              </p>
            )}
          </div>

          <SubmitButton submitting={submitting} icon={LogIn} label="Sign in" busyLabel="Simulating sign-in…"
            busyAnnouncement="Simulating sign-in. No data is sent." />

          <DemoOutcome name="login-demo-outcome" value={outcome} options={OUTCOMES} disabled={submitting} onChange={setOutcome} />
        </AuthForm>
      )}

      <AccountSwitch prompt="New to CLMS?" to="/register" label="Create a parent account" />
    </>
  )
}
