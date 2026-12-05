import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { describedBy } from './describedBy'
import { FieldError } from './Field'
import styles from './Field.module.css'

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
        <input {...props} id={inputId} type="checkbox" aria-invalid={error ? true : props['aria-invalid']}
          aria-describedby={describedBy({ id: inputId, own: props['aria-describedby'], error })} />
        <span>{label}</span>
      </label>
      {error && <FieldError id={`${inputId}-error`}>{error}</FieldError>}
    </div>
  )
}
