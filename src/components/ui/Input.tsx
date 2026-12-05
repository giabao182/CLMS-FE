import { useId, type InputHTMLAttributes } from 'react'
import styles from './Field.module.css'
import { FieldError } from './FieldError'
import { describedBy } from './describedBy'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: string
  error?: string
}

export function Input({ label, hint, error, id, className = '', ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={inputId}>{label}</label>
      <input {...props} id={inputId} className={[styles.control, className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : props['aria-invalid']} aria-describedby={describedBy(props['aria-describedby'], inputId, hint, error)} />
      {hint && <p id={`${inputId}-hint`} className={styles.hint}>{hint}</p>}
      {error && <FieldError id={`${inputId}-error`}>{error}</FieldError>}
    </div>
  )
}
