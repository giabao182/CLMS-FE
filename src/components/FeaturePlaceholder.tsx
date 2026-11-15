import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from './ui/Card'
import { PageHeader } from './PageHeader'

export function FeaturePlaceholder({ code, title, description, icon: Icon, emptyTitle, children, action }: {
  code: string; title: string; description: string; icon: LucideIcon
  emptyTitle: string; children: ReactNode; action?: ReactNode
}) {
  return (
    <>
      <PageHeader code={code} title={title} description={description} action={action} />
      <Card className="placeholder">
        <span className="feature-icon"><Icon size={32} aria-hidden="true" /></span>
        <span className="pill">Màn hình đang phát triển</span>
        <h2>{emptyTitle}</h2>
        <div className="placeholder-description">{children}</div>
      </Card>
    </>
  )
}
