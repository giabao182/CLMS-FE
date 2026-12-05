import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { ShieldCheck, ShieldOff } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { api, ApiError, errorText } from '../../shared/api/client'
import type { TwoStepSetup, TwoStepStatus } from '../../shared/api/types'
import { QrCode } from './QrCode'
import { codeError, recoveryCodeError, setupKeyGroups } from './codes'
import styles from './TwoStepCard.module.css'

type View =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'off' }
  | { kind: 'setup'; setup: TwoStepSetup }
  | { kind: 'codes'; codes: string[] }
  | { kind: 'on'; recoveryCodesLeft: number }

const viewOf = (status: TwoStepStatus): View =>
  status.enabled ? { kind: 'on', recoveryCodesLeft: status.recoveryCodesLeft } : { kind: 'off' }
const unavailable = (): View => ({ kind: 'unavailable' })

const wrongSetupCode = "That code didn't work. Check the time on your phone and try again."
const wrongTurnOff = 'Check your password and code, then try again.'

export function TwoStepCard() {
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  const load = () => api.twoStep().then(viewOf, unavailable).then(setView)

  useEffect(() => {
    const controller = new AbortController()
    api.twoStep(controller.signal).then(viewOf, unavailable)
      .then((next) => { if (!controller.signal.aborted) setView(next) })
    return () => controller.abort()
  }, [])

  const show = (next: View) => {
    setView(next)
    setCode('')
    setPassword('')
    setUseRecovery(false)
    setError('')
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  const run = async (action: () => Promise<void>, rejected: string) => {
    setBusy(true)
    setError('')
    setNotice('')
    try { await action() }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 400) setError(rejected)
      else if (failure instanceof ApiError && failure.status === 409) { setError(''); await load() }
      else setError(errorText(failure))
    }
    finally { setBusy(false) }
  }

  const start = () => run(async () => show({ kind: 'setup', setup: await api.startTwoStep() }), errorText(new ApiError(400)))

  const confirm = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalid = codeError(code)
    if (invalid) { setError(invalid); return }
    await run(async () => show({ kind: 'codes', codes: await api.confirmTwoStep(code) }), wrongSetupCode)
  }

  const turnOff = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalid = (!password ? 'Enter your password.' : '') || (useRecovery ? recoveryCodeError(code) : codeError(code))
    if (invalid) { setError(invalid); return }
    await run(async () => {
      await api.turnOffTwoStep(password, useRecovery ? { recoveryCode: code } : { code })
      show({ kind: 'off' })
    }, wrongTurnOff)
  }

  const copy = async (codes: string[]) => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'))
      setNotice('Recovery codes copied.')
    } catch {
      setNotice('Copying is not available in this browser. Write the codes down instead.')
    }
  }

  return <Card className={styles.card} aria-busy={view.kind === 'loading' || busy}>
    <h2 ref={heading} tabIndex={-1}>Two-step verification</h2>
    {view.kind === 'loading' && <p role="status">Checking your sign-in settings…</p>}
    {view.kind === 'unavailable' && <>
      <Notice tone="danger" role="alert">Your sign-in settings could not be loaded.</Notice>
      <Button variant="secondary" onClick={() => { setView({ kind: 'loading' }); void load() }}>Try again</Button>
    </>}
    {error && <Notice tone="danger" role="alert">{error}</Notice>}
    {notice && <Notice tone="info" role="status">{notice}</Notice>}

    {view.kind === 'off' && <>
      <p role="status">Two-step verification is off.</p>
      <p className={styles.muted}>Turn it on to ask for a code from an authenticator app on your phone each time you sign in, after your password.</p>
      <Button disabled={busy} onClick={() => void start()}>{busy ? 'Starting…' : 'Turn on'} <ShieldCheck size={16} aria-hidden="true" /></Button>
    </>}

    {view.kind === 'setup' && <>
      <ol className={styles.steps}>
        <li>Open an authenticator app on your phone and add an account.</li>
        <li>Scan this QR code, or type the setup key below.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      <QrCode value={view.setup.uri} label="QR code for your authenticator app. If you cannot scan it, type the setup key shown below." />
      <p>Setup key: <code aria-label="Setup key" className={styles.key}>{setupKeyGroups(view.setup.secret)}</code></p>
      <form noValidate className={styles.form} onSubmit={(event) => void confirm(event)} aria-busy={busy}>
        <Input label="Code from the app" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
          value={code} onChange={(event) => setCode(event.target.value.trim())} readOnly={busy} required />
        <div className={styles.actions}>
          <Button type="submit" disabled={busy}>{busy ? 'Confirming…' : 'Confirm'}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => show({ kind: 'off' })}>Cancel</Button>
        </div>
      </form>
    </>}

    {view.kind === 'codes' && <>
      <Notice tone="success" role="status" title="Two-step verification is on">
        <p>Save your recovery codes somewhere safe. Each code signs you in once if you cannot use your phone. They are shown only now.</p>
      </Notice>
      <ol aria-label="Recovery codes" className={styles.codes}>{view.codes.map((value) => <li key={value}>{value}</li>)}</ol>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={() => void copy(view.codes)}>Copy codes</Button>
        <Button onClick={() => { setNotice(''); void load().then(() => heading.current?.focus({ preventScroll: true })) }}>Done</Button>
      </div>
    </>}

    {view.kind === 'on' && <>
      <p role="status">Two-step verification is on.</p>
      <p className={styles.muted}>Recovery codes left: {view.recoveryCodesLeft}</p>
      <form noValidate className={styles.form} onSubmit={(event) => void turnOff(event)} aria-busy={busy}>
        <h3>Turn off two-step verification</h3>
        <Input label="Password" name="password" type="password" autoComplete="current-password" maxLength={128}
          value={password} onChange={(event) => setPassword(event.target.value)} readOnly={busy} required />
        {useRecovery
          ? <Input key="recovery" label="Recovery code" name="recoveryCode" autoComplete="off" maxLength={32}
            value={code} onChange={(event) => setCode(event.target.value.trim())} readOnly={busy} required />
          : <Input key="code" label="Code from the app" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            value={code} onChange={(event) => setCode(event.target.value.trim())} readOnly={busy} required />}
        <div className={styles.actions}>
          <Button type="submit" variant="secondary" disabled={busy}>{busy ? 'Turning off…' : 'Turn off'} <ShieldOff size={16} aria-hidden="true" /></Button>
          <Button variant="secondary" disabled={busy} onClick={() => { setUseRecovery(!useRecovery); setCode(''); setError('') }}>
            {useRecovery ? 'Use a code from the app' : 'Use a recovery code'}
          </Button>
        </div>
      </form>
    </>}
  </Card>
}
