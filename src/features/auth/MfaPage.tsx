import { useRef, useState, type SubmitEvent } from 'react'
import { ArrowRight, RotateCcw, ShieldCheck } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { AccountSwitch, AuthForm, DemoNote, DemoOutcome, SimulatedError, SimulatedResult, SubmitButton } from './AuthDemo'
import { focusFormField, useSimulatedDelay } from './authForm'
import shared from './AuthDemo.module.css'
import styles from './MfaPage.module.css'

type Outcome = 'success' | 'invalid'
type Status = 'idle' | 'submitting' | 'simulated'

const OUTCOMES: ReadonlyArray<{ value: Outcome; label: string }> = [
  { value: 'success', label: 'Simulate success' },
  { value: 'invalid', label: 'Simulate incorrect code' },
]

// The MFA mechanism (delivery channel, code length, expiry, retry limits) has not been decided,
// so only presence and digits are checked. Spaces are ignored so "123 456" is accepted.
function validate(code: string): string | undefined {
  const digits = code.replace(/\s/g, '')
  if (!digits) return 'Enter the verification code.'
  if (!/^\d+$/.test(digits)) return 'Use digits only.'
  return undefined
}

export function MfaPage() {
  const formRef = useRef<HTMLFormElement>(null)
  const runAfterDelay = useSimulatedDelay()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitted, setSubmitted] = useState(false)
  const [status, setStatus] = useState<Status>('idle')
  const [simulatedError, setSimulatedError] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>('success')

  const focusCode = () => focusFormField(formRef.current, 'code')

  const updateCode = (value: string) => {
    setCode(value)
    if (submitted) setError(validate(value))
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (status !== 'idle') return
    setSubmitted(true)
    setSimulatedError(false)
    const nextError = validate(code)
    setError(nextError)
    if (nextError) {
      focusCode()
      return
    }
    setStatus('submitting')
    runAfterDelay(() => {
      setSubmitted(false)
      setCode('')
      if (outcome === 'success') {
        setStatus('simulated')
        return
      }
      setStatus('idle')
      setSimulatedError(true)
      focusCode()
    })
  }

  const resetDemo = () => {
    setStatus('idle')
    setError(undefined)
    setSimulatedError(false)
    window.setTimeout(focusCode)
  }

  const submitting = status === 'submitting'

  return (
    <>
      <PageHeader code="S03" title="Two-step verification" description="An additional verification step for your parent account." />

      <DemoNote>Demo only: two-step verification is not implemented. No code is sent or checked, and how codes are delivered has not been decided. Do not enter a real code.</DemoNote>

      {status === 'simulated' ? (
        <SimulatedResult title="Verification simulated — you are not signed in" actions={<>
          <ButtonLink to="/dashboard">Open demo overview <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
          <Button variant="secondary" onClick={resetDemo}><RotateCcw size={16} aria-hidden="true" />Back to verification form</Button>
        </>}>
          No code was checked and no session was created. The demo overview is open to everyone and does not require an account.
        </SimulatedResult>
      ) : (
        <AuthForm ref={formRef} onSubmit={handleSubmit} aria-busy={submitting}>
          {simulatedError && (
            <SimulatedError title="The verification code is incorrect." detail="Check the code and try again."
              note="Simulated demo response — no code was checked." />
          )}

          <p className={styles.intro}>Enter the verification code for your parent account to continue.</p>

          <div className={styles.codeGroup}>
            <Input label="Verification code" name="code" inputMode="numeric" autoComplete="off" spellCheck={false}
              className={styles.codeInput} hint="Digits only. Code length and delivery have not been decided for this demo."
              value={code} error={error} readOnly={submitting} onChange={(event) => updateCode(event.target.value)} />
            <button type="button" className={shared.textButton} aria-expanded={showHelp}
              aria-controls="mfa-help-note" onClick={() => setShowHelp((open) => !open)}>
              Didn’t get a code?
            </button>
            {showHelp && (
              <p id="mfa-help-note" className={shared.inlineNote}>
                Sending and resending codes are not implemented in this demo.
              </p>
            )}
          </div>

          <SubmitButton submitting={submitting} icon={ShieldCheck} label="Verify" busyLabel="Simulating verification…"
            busyAnnouncement="Simulating verification. No data is sent." />

          <DemoOutcome name="mfa-demo-outcome" value={outcome} options={OUTCOMES} disabled={submitting} onChange={setOutcome} />
        </AuthForm>
      )}

      <AccountSwitch prompt="Want to use a different account?" to="/login" label="Back to sign in" />
    </>
  )
}
