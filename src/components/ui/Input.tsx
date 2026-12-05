import { useId, type InputHTMLAttributes } from 'react'
import { classNames } from './classNames'
import { describedBy } from './describedBy'
import { Field } from './Field'
import styles from './Field.module.css'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: string
  error?: string
}

export function Input({ label, hint, error, id, className, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      <input {...props} id={inputId} className={classNames(styles.control, className)}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={describedBy({ id: inputId, own: props['aria-describedby'], hint, error })} />
    </Field>
  )
}
