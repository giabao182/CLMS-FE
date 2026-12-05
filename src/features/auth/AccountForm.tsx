import { useEffect, useRef, useState, type ComponentProps, type SubmitEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { api, ApiError, errorText } from '../../shared/api/client'
import { useSession } from '../../shared/sessionContext'
import { PageHeader } from '../../components/PageHeader'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import styles from './AccountForm.module.css'
import { emailError } from './emailValidation'

export function AccountForm({ register = false }: { register?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [createdEmail, setCreatedEmail] = useState('')
  const controller = useRef<AbortController | null>(null)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const session = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (createdEmail) resultHeading.current?.focus({ preventScroll: true })
  }, [createdEmail])

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (controller.current) return
    const validation = emailError(email)
      || (!password ? 'Enter your password.' : '')
      || (password.length > 128 ? 'Use at most 128 characters for the password.' : '')
      || (register && password.length < 12 ? 'Use at least 12 characters for the password.' : '')
      || (register && password !== confirmation ? 'Passwords do not match.' : '')
    if (validation) { setError(validation); return }
    const active = new AbortController()
    controller.current = active
    setBusy(true)
    setError('')
    let signedIn = false
    try {
      if (register) {
        const account = await api.register(email, password, active.signal)
        if (!active.signal.aborted) {
          setCreatedEmail(account.email)
          setPassword('')
          setConfirmation('')
        }
      } else {
        await api.login(email, password, active.signal)
        signedIn = true
        await session.establish()
        if (!active.signal.aborted) navigate('/dashboard', { replace: true })
      }
    } catch (failure) {
      if (!active.signal.aborted) {
        setPassword('')
        setConfirmation('')
        setError(failure instanceof ApiError && failure.status === 401
          ? (signedIn ? 'You signed in, but this browser did not keep you signed in. Allow cookies for this site and try again.' : 'The email or password is incorrect.')
          : failure instanceof ApiError && failure.status === 409 ? 'This email is already registered. Sign in instead.'
          : errorText(failure))
      }
    } finally {
      if (controller.current === active) controller.current = null
      if (!active.signal.aborted) setBusy(false)
    }
  }

  return <>
    <PageHeader title={register ? 'Sign up' : 'Sign in'} description={register ? 'Create your parent account.' : 'Access your parent workspace.'} />
    {location.state?.signInRequired && !createdEmail && <p role="status">Please sign in to continue. Your session may have expired.</p>}
    {createdEmail ? <div role="status">
      <h2 ref={resultHeading} tabIndex={-1}>Account created</h2>
      <p>Sign in with {createdEmail}.</p>
      <Link to="/login">Sign in</Link>
    </div> : <AuthForm onSubmit={submit} aria-busy={busy}>
      {error && <p role="alert" className="field-error">{error}</p>}
      <Input label="Email" name="email" type="email" autoComplete="username" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} readOnly={busy} required />
      <Input label="Password" name="password" type={show ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} readOnly={busy} hint={register ? '12–128 characters.' : undefined} required />
      {register && <Input label="Confirm password" name="confirmPassword" type={show ? 'text' : 'password'} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} readOnly={busy} required />}
      <Checkbox label="Show password" checked={show} onChange={setShow} disabled={busy} />
      <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</Button>
    </AuthForm>}
    <p className={styles.switchAccount}>{register ? 'Already have an account? ' : 'New to CLMS? '}<Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
  </>
}

function AuthForm(props: ComponentProps<'form'>) {
  return <form noValidate className={styles.form} {...props} />
}

function Checkbox({ label, checked, disabled, onChange }: {
  label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void
}) {
  return (
    <label className={styles.checkbox}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  )
}
