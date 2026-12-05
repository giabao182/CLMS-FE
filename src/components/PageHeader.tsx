import type { ReactNode } from 'react'
import styles from './PageHeader.module.css'

export function PageHeader({ title, description, action }: {
  title: string; description: string; action?: ReactNode
}) {
  return (
    <div className={styles.header}>
      <div className={styles.text}><h1>{title}</h1><p className={styles.description}>{description}</p></div>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  )
}
