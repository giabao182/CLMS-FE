import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import { api, ApiError, errorText } from '../../shared/api/client'
import { useSession } from '../../shared/sessionContext'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { proofError, proofOf } from '../security/codes'
import { ProofInput, ProofSwitch } from '../security/ProofInput'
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
    const invalid = proofError(useRecovery, code)
    if (invalid) { setError(invalid); return }
    const active = new AbortController()
    controller.current = active
    setBusy(true)
    setError('')
    try {
      await api.secondFactor(proofOf(useRecovery, code), active.signal)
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
    <ProofInput useRecovery={useRecovery} value={code} onChange={setCode} readOnly={busy} autoFocus />
    <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Verify'}</Button>
    <div className={styles.secondary}>
      <ProofSwitch useRecovery={useRecovery} disabled={busy} onSwitch={switchMethod} />
      <Button variant="secondary" disabled={busy} onClick={onBack}>Back</Button>
    </div>
  </form>
}
