import { CircleAlert } from 'lucide-react'
import styles from './Field.module.css'

export function FieldError({ id, children }: { id: string; children: string }) {
  return <p id={id} className={styles.error} role="alert"><CircleAlert size={16} aria-hidden="true" />{children}</p>
}
