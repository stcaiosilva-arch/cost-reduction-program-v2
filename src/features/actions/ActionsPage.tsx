import { useAuth } from '../../app/providers/AuthProvider'
import { hasPermission } from '../../lib/permissions'
import { useMemo, useState } from 'react'
import { CheckCircle2, CircleAlert, Clock3, ListTodo, Search, ShieldAlert, UserRound } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { SearchInput, Select } from '../../components/forms/Fields'
import { AccordionList, type AccordionGroup } from '../../components/ui/AccordionList'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { KPICard } from '../../components/ui/KPICard'
import { PageHeader } from '../../components/ui/PageHeader'
import { formatDate } from '../../lib/utils/formatters'
import type { ActionStatus, ProgramAction } from '../../types/domain'

export default function ActionsPage() {
  const {profile}=useAuth()
  const { data, loading, updateAction } = useAppData()
  const [query, setQuery] = useState(''), [status, setStatus] = useState('Todos'), [squad, setSquad] = useState('Todos')
  const filtered = useMemo(() => data?.actions.filter((action) => (status === 'Todos' || action.status === status) && (squad === 'Todos' || action.squadId === squad) && `${action.description} ${action.owner}`.toLowerCase().includes(query.toLowerCase())) ?? [], [data, status, squad, query])
  if (loading) return <LoadingState label="Carregando central de ações…"/>
  if (!data) return <ErrorState message="Ações indisponíveis."/>
  const count = (value: ActionStatus) => data.actions.filter((action) => action.status === value).length
  const groups: AccordionGroup<ProgramAction>[] = data.squads.map((team) => {
    const actions = filtered.filter((action) => action.squadId === team.id)
    const pending = actions.filter((action) => !['Completed', 'Cancelled'].includes(action.status)).length
    const blocked = actions.filter((action) => action.status === 'Blocked').length
    return { id: team.id, marker: team.name.slice(0, 2).toUpperCase(), title: team.name, subtitle: `Liderança: ${team.leader}`, tag: blocked ? <Badge tone="red">{`${blocked} bloqueada${blocked > 1 ? 's' : ''}`}</Badge> : undefined, meta: <><strong>{pending}</strong><span>pendentes</span></>, items: actions }
  }).filter((group) => group.items.length)
  const renderAction = (action: ProgramAction) => {
    const overdue = action.dueDate < new Date().toISOString().slice(0, 10) && !['Completed', 'Cancelled'].includes(action.status)
    return <><div className="action-item-main"><div className="action-origin">{action.origin}</div><strong>{action.description}</strong><div className="action-owner"><UserRound size={13}/>{action.owner}</div></div><div className="action-item-detail"><Badge>{action.priority}</Badge><span className={overdue ? 'action-due overdue' : 'action-due'}><Clock3 size={13}/>{formatDate(action.dueDate)}{overdue && <small>em atraso</small>}</span><Select disabled={!profile||!hasPermission(profile.role,'canEditIdea')||(!hasPermission(profile.role,'canEditAllSquads')&&profile.squadId!==action.squadId)} aria-label={`Status de ${action.description}`} value={action.status} onChange={(event) => void updateAction(action.id, { status: event.target.value as ActionStatus, completedAt: event.target.value === 'Completed' ? new Date().toISOString().slice(0, 10) : undefined })} className="action-status"><option>Open</option><option>In Progress</option><option>Blocked</option><option>Completed</option><option>Cancelled</option></Select></div></>
  }
  return <><PageHeader eyebrow="Follow-up central" title="Ações" description="Pendências originadas por ideias, MBI, MCE, reuniões e pela gestão do programa."/><div className="kpi-grid"><KPICard label="Total" value={String(data.actions.length)} hint="ações registradas" icon={ListTodo}/><KPICard label="Abertas" value={String(count('Open'))} hint="aguardando início" icon={Clock3}/><KPICard label="Em progresso" value={String(count('In Progress'))} hint="em execução" icon={Search}/><KPICard label="Bloqueadas" value={String(count('Blocked'))} hint="exigem decisão" icon={ShieldAlert} tone="red"/><KPICard label="Concluídas" value={String(count('Completed'))} hint="no período" icon={CheckCircle2} tone="green"/></div><Card className="actions-card"><div className="toolbar"><SearchInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar ação ou responsável…"/><Select aria-label="Filtrar por status" value={status} onChange={(event) => setStatus(event.target.value)} className="max-w-40"><option>Todos</option><option>Open</option><option>In Progress</option><option>Blocked</option><option>Completed</option><option>Cancelled</option></Select><Select aria-label="Filtrar por squad" value={squad} onChange={(event) => setSquad(event.target.value)} className="max-w-36"><option>Todos</option>{data.squads.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</Select></div><AccordionList title="Ações por squad" groups={groups} getItemKey={(action) => action.id} renderItem={renderAction} empty="Nenhuma ação corresponde aos filtros selecionados."/><div className="mt-4 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-[10px] text-amber-800"><CircleAlert size={15}/>Prazos vencidos são destacados automaticamente.</div></Card></>
}
