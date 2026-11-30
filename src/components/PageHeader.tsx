import type { ReactNode } from 'react'

export function PageHeader({ title, description, action }: {
  code: string; title: string; description: string; action?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1><p className="muted">{description}</p></div>
      {action && <div className="page-action">{action}</div>}
    </div>
  )
}
