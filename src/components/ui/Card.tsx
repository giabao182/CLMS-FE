import type { HTMLAttributes } from 'react'
import styles from './Card.module.css'
import { classNames } from './classNames'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={classNames(styles.card, className)} {...props} />
}
