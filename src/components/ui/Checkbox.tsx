import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import styles from './Field.module.css'
import { FieldError } from './FieldError'
import { describedBy } from './describedBy'

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  error?: string
}

export function Checkbox({ label, error, id, ...props }: CheckboxProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <div className={styles.field}>
      <label className={styles.check}>
        <input {...props} id={inputId} type="checkbox"
          aria-invalid={error ? true : props['aria-invalid']} aria-describedby={describedBy(props['aria-describedby'], inputId, undefined, error)} />
        <span>{label}</span>
      </label>
      {error && <FieldError id={`${inputId}-error`}>{error}</FieldError>}
    </div>
  )
}
