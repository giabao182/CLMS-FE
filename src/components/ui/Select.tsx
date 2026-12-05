import { useId, type SelectHTMLAttributes } from 'react'
import styles from './Field.module.css'
import { FieldError } from './FieldError'
import { describedBy } from './describedBy'

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  hint?: string
  error?: string
}

export function Select({ label, hint, error, id, className = '', ...props }: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={selectId}>{label}</label>
      <select {...props} id={selectId} className={[styles.control, className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : props['aria-invalid']} aria-describedby={describedBy(props['aria-describedby'], selectId, hint, error)} />
      {hint && <p id={`${selectId}-hint`} className={styles.hint}>{hint}</p>}
      {error && <FieldError id={`${selectId}-error`}>{error}</FieldError>}
    </div>
  )
}
