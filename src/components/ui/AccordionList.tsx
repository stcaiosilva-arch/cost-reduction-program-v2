import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronsUpDown } from 'lucide-react'
import { cn } from '../../lib/utils/formatters'
import './AccordionList.css'

export interface AccordionGroup<T> { id: string; marker: ReactNode; title: string; subtitle?: string; tag?: ReactNode; meta?: ReactNode; items: T[] }
interface Props<T> { title: string; groups: AccordionGroup<T>[]; getItemKey: (item: T) => string; renderItem: (item: T) => ReactNode; empty?: ReactNode }

export function AccordionList<T>({ title, groups, getItemKey, renderItem, empty }: Props<T>) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(groups[0] ? [groups[0].id] : []))
  const allExpanded = groups.length > 0 && groups.every((group) => expanded.has(group.id))
  useEffect(() => { setExpanded((current) => { const ids = new Set(groups.map((group) => group.id)); const next = new Set([...current].filter((id) => ids.has(id))); if (!next.size && groups[0]) next.add(groups[0].id); return next }) }, [groups])
  const toggleGroup = (id: string) => setExpanded((current) => current.has(id) ? new Set([...current].filter((key) => key !== id)) : new Set([id]))
  const toggleAll = () => setExpanded(allExpanded ? new Set() : new Set(groups.map((group) => group.id)))
  return <section className="accordion-list" aria-label={title}>
    <header className="accordion-list-header"><div><h2>{title}</h2><p>{groups.length} {groups.length === 1 ? 'grupo' : 'grupos'} · {groups.reduce((sum, group) => sum + group.items.length, 0)} itens</p></div>{groups.length > 0 && <button type="button" className="accordion-expand-all" onClick={toggleAll} aria-expanded={allExpanded}><ChevronsUpDown size={15}/>{allExpanded ? 'Recolher todos' : 'Expandir todos'}</button>}</header>
    <div className="accordion-groups">{groups.map((group) => { const isOpen = expanded.has(group.id); const panelId = `accordion-panel-${group.id}`; return <article className={cn('accordion-group', isOpen && 'open')} key={group.id}><button type="button" className="accordion-group-trigger" onClick={() => toggleGroup(group.id)} aria-expanded={isOpen} aria-controls={panelId}><span className="accordion-marker">{group.marker}</span><span className="accordion-group-copy"><strong>{group.title}</strong>{group.subtitle && <small>{group.subtitle}</small>}</span>{group.tag && <span className="accordion-group-tag">{group.tag}</span>}{group.meta && <span className="accordion-group-meta">{group.meta}</span>}<ChevronDown className="accordion-chevron" size={18}/></button>{isOpen && <div className="accordion-panel" id={panelId}>{group.items.map((item) => <div className="accordion-item" key={getItemKey(item)}>{renderItem(item)}</div>)}</div>}</article> })}{groups.length === 0 && <div className="accordion-empty">{empty ?? 'Nada para exibir.'}</div>}</div>
  </section>
}
