import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import { api, ApiError, errorText } from '../../shared/api/client'
import { useSession } from '../../shared/sessionContext'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { codeError, recoveryCodeError } from '../security/codes'
import styles from './AccountForm.module.css'

export const wrongCodeText = "That code didn't work. Try again or start over."

export function SecondFactorStep({ onBack }: { onBack: () => void }) {
  const [useRecovery, setUseRecovery] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const session = useSession()
  const navigate = useNavigate()
  useEffect(() => () => controller.current?.abort(), [])

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (controller.current) return
    const invalid = useRecovery ? recoveryCodeError(code) : codeError(code)
    if (invalid) { setError(invalid); return }
    const active = new AbortController()
    controller.current = active
    setBusy(true)
    setError('')
    try {
      await api.secondFactor(useRecovery ? { recoveryCode: code } : { code }, active.signal)
      await session.establish()
      if (!active.signal.aborted) navigate('/dashboard', { replace: true })
    } catch (failure) {
      if (!active.signal.aborted) {
        setCode('')
        setError(failure instanceof ApiError && failure.status === 401 ? wrongCodeText : errorText(failure))
      }
    } finally {
      if (controller.current === active) controller.current = null
      if (!active.signal.aborted) setBusy(false)
    }
  }

  const switchMethod = () => {
    setUseRecovery(!useRecovery)
    setCode('')
    setError('')
  }

  return <form noValidate className={styles.form} onSubmit={(event) => void submit(event)} aria-busy={busy}>
    <p role="status">{useRecovery
      ? 'Enter one of the recovery codes you saved when you turned on two-step verification.'
      : 'Enter the 6-digit code from your authenticator app.'}</p>
    {error && <Notice tone="danger" role="alert">{error}</Notice>}
    {useRecovery
      ? <Input key="recovery" label="Recovery code" name="recoveryCode" autoComplete="off" maxLength={32} autoFocus
        value={code} onChange={(event) => setCode(event.target.value.trim())} readOnly={busy} required />
      : <Input key="code" label="Code from the app" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
        value={code} onChange={(event) => setCode(event.target.value.trim())} readOnly={busy} required />}
    <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Verify'}</Button>
    <div className={styles.secondary}>
      <Button variant="secondary" disabled={busy} onClick={switchMethod}>{useRecovery ? 'Use a code from the app' : 'Use a recovery code'}</Button>
      <Button variant="secondary" disabled={busy} onClick={onBack}>Back</Button>
    </div>
  </form>
}
