import type { ReactNode } from 'react'
import { cn } from '../../lib/utils/formatters'

export interface TabItem { id: string; label: string; content: ReactNode }
export function Tabs({ tabs, active, onChange }: { tabs: TabItem[]; active: string; onChange: (id: string) => void }) {
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0]
  return <div><div className="tabs" role="tablist">{tabs.map((tab) => <button key={tab.id} className={cn(active === tab.id && 'active')} onClick={() => onChange(tab.id)}>{tab.label}</button>)}</div><div className="tab-content">{current.content}</div></div>
}
