import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'
import styles from './Button.module.css'

type Variant = 'primary' | 'secondary'

const classes = (variant: Variant, className: string) => [styles.button, styles[variant], className].filter(Boolean).join(' ')

export function Button({ variant = 'primary', className = '', type = 'button', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} className={classes(variant, className)} {...props} />
}

export function ButtonLink({ variant = 'primary', className = '', ...props }:
  LinkProps & { variant?: Variant }) {
  return <Link className={classes(variant, className)} {...props} />
}
