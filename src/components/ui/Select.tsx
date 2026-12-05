import { useId, type SelectHTMLAttributes } from 'react'
import { classNames } from './classNames'
import { describedBy } from './describedBy'
import { Field } from './Field'
import styles from './Field.module.css'

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  hint?: string
  error?: string
}

export function Select({ label, hint, error, id, className, ...props }: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  return (
    <Field id={selectId} label={label} hint={hint} error={error}>
      <select {...props} id={selectId} className={classNames(styles.control, className)}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={describedBy({ id: selectId, own: props['aria-describedby'], hint, error })} />
    </Field>
  )
}
