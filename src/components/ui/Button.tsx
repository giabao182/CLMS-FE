import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'

type Variant = 'primary' | 'secondary'

export function Button({ variant = 'primary', className = '', type = 'button', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} className={`button button--${variant} ${className}`} {...props} />
}

export function ButtonLink({ variant = 'primary', className = '', ...props }:
  LinkProps & { variant?: Variant }) {
  return <Link className={`button button--${variant} ${className}`} {...props} />
}
