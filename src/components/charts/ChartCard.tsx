import type { ReactNode } from 'react'
import { Card, CardHeader } from '../ui/Card'

export function ChartCard({ title, subtitle, children, action, className = '' }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return <Card className={className}><CardHeader title={title} subtitle={subtitle} action={action}/><div className="chart-body">{children}</div></Card>
}
