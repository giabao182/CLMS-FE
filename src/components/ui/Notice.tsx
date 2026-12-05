import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import styles from './Notice.module.css'

type Tone = 'info' | 'success' | 'warning' | 'danger'

const icons = { info: Info, success: CircleCheck, warning: CircleAlert, danger: TriangleAlert }

export function Notice({ tone, title, children, className = '', ...props }: Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  tone: Tone
  title?: ReactNode
  children: ReactNode
}) {
  const Icon = icons[tone]
  return <div className={[styles.notice, styles[tone], className].filter(Boolean).join(' ')} {...props}>
    <Icon size={20} aria-hidden="true" />
    {title && <h2 className={styles.title}>{title}</h2>}
    <div className={styles.body}>{children}</div>
  </div>
}
