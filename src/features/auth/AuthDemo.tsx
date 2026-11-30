import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CircleAlert, FlaskConical, Info, LoaderCircle, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import styles from './AuthDemo.module.css'

// Building blocks shared by the auth demo screens (S01–S03). Every simulated response
// must say clearly that no real authentication happened.

export function DemoNote({ children }: { children: ReactNode }) {
  return (
    <p className={styles.demoNote}>
      <Info size={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

export function SimulatedError({ title, detail, note }: { title: string; detail: string; note: string }) {
  return (
    <div className={styles.formError} role="alert">
      <CircleAlert size={18} aria-hidden="true" />
      <div>
        <p><strong>{title}</strong> {detail}</p>
        <p className={styles.formErrorNote}>{note}</p>
      </div>
    </div>
  )
}

/** Replaces the form after a simulated success. Takes focus when it appears. */
export function SimulatedResult({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <div ref={ref} tabIndex={-1} className={styles.result} role="status" aria-labelledby={titleId}>
      <span className={styles.resultIcon}><FlaskConical size={22} aria-hidden="true" /></span>
      <h2 id={titleId}>{title}</h2>
      <p>{children}</p>
      <div className={styles.resultActions}>{actions}</div>
    </div>
  )
}

export function SubmitButton({ submitting, label, busyLabel, busyAnnouncement, icon: Icon }: {
  submitting: boolean; label: string; busyLabel: string; busyAnnouncement: string; icon: LucideIcon
}) {
  return (
    <>
      <Button type="submit" className={styles.submit} disabled={submitting}>
        {submitting
          ? <><LoaderCircle size={18} className={styles.spinner} aria-hidden="true" />{busyLabel}</>
          : <><Icon size={18} aria-hidden="true" />{label}</>}
      </Button>
      <p className={styles.srOnly} aria-live="polite">{submitting ? busyAnnouncement : ''}</p>
    </>
  )
}

export function Checkbox({ label, checked, disabled, onChange }: {
  label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void
}) {
  return (
    <label className={styles.checkbox}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  )
}

export function DemoOutcome<T extends string>({ name, value, options, disabled, onChange }: {
  name: string; value: T; options: ReadonlyArray<{ value: T; label: string }>
  disabled?: boolean; onChange: (value: T) => void
}) {
  return (
    <fieldset className={styles.demoControls} disabled={disabled}>
      <legend><FlaskConical size={15} aria-hidden="true" />Demo outcome</legend>
      <p>Choose which response to simulate after a valid submission. This only previews interface states.</p>
      <div className={styles.outcomeOptions}>
        {options.map((option) => (
          <label key={option.value} className={styles.radio}>
            <input type="radio" name={name} value={option.value} checked={value === option.value}
              onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function AccountSwitch({ prompt, to, label }: { prompt: string; to: string; label: string }) {
  return <p className={styles.switchAccount}>{prompt} <Link to={to}>{label}</Link></p>
}

/** Form wrapper: custom validation only (noValidate) and consistent spacing. */
export function AuthForm({ className = '', ...props }: ComponentProps<'form'>) {
  return <form noValidate className={`${styles.form} ${className}`} {...props} />
}
