import { useMemo, useState } from 'react'
import { CheckCircle2, CircleAlert, Clock3, ListTodo, Search, ShieldAlert } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { KPICard } from '../../components/ui/KPICard'
import { Card } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { SearchInput, Select } from '../../components/forms/Fields'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { formatDate } from '../../lib/utils/formatters'
import type { ActionStatus, ProgramAction } from '../../types/domain'

export default function ActionsPage(){
  const {data,loading,updateAction}=useAppData(),[query,setQuery]=useState(''),[status,setStatus]=useState('Todos'),[squad,setSquad]=useState('Todos')
  const filtered=useMemo(()=>data?.actions.filter((a)=>(status==='Todos'||a.status===status)&&(squad==='Todos'||a.squadId===squad)&&`${a.description} ${a.owner}`.toLowerCase().includes(query.toLowerCase()))??[],[data,status,squad,query])
  if(loading)return <LoadingState label="Carregando central de ações…"/>
  if(!data)return <ErrorState message="Ações indisponíveis."/>
  const open=data.actions.filter((a)=>a.status==='Open').length,inProgress=data.actions.filter((a)=>a.status==='In Progress').length,blocked=data.actions.filter((a)=>a.status==='Blocked').length,completed=data.actions.filter((a)=>a.status==='Completed').length
  const columns:Column<ProgramAction>[]=[{key:'action',header:'Ação',render:(a)=><div><div className="table-primary">{a.description}</div><div className="table-secondary">Origem: {a.origin}</div></div>},{key:'squad',header:'Squad',render:(a)=>data.squads.find((s)=>s.id===a.squadId)?.name},{key:'owner',header:'Responsável',render:(a)=><span className="block max-w-40 truncate">{a.owner}</span>},{key:'priority',header:'Prioridade',render:(a)=><Badge>{a.priority}</Badge>},{key:'due',header:'Prazo',render:(a)=><span className={a.dueDate<'2026-08-26'&&!['Completed','Cancelled'].includes(a.status)?'font-bold text-red-600':''}>{formatDate(a.dueDate)}</span>},{key:'status',header:'Status',render:(a)=><Select aria-label={`Status de ${a.description}`} value={a.status} onClick={(e)=>e.stopPropagation()} onChange={(e)=>updateAction(a.id,{status:e.target.value as ActionStatus,completedAt:e.target.value==='Completed'?new Date().toISOString().slice(0,10):undefined})} className="min-w-32"><option>Open</option><option>In Progress</option><option>Blocked</option><option>Completed</option><option>Cancelled</option></Select>}]
  return <><PageHeader eyebrow="Follow-up central" title="Ações" description="Pendências originadas por ideias, MBI, MCE, reuniões e pela gestão do programa."/><div className="kpi-grid"><KPICard label="Total" value={String(data.actions.length)} hint="ações registradas" icon={ListTodo}/><KPICard label="Abertas" value={String(open)} hint="aguardando início" icon={Clock3}/><KPICard label="Em progresso" value={String(inProgress)} hint="em execução" icon={Search}/><KPICard label="Bloqueadas" value={String(blocked)} hint="exigem decisão" icon={ShieldAlert} tone="red"/><KPICard label="Concluídas" value={String(completed)} hint="no período" icon={CheckCircle2} tone="green"/></div><Card><div className="toolbar"><SearchInput value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Buscar ação ou responsável…"/><Select value={status} onChange={(e)=>setStatus(e.target.value)} className="max-w-40"><option>Todos</option><option>Open</option><option>In Progress</option><option>Blocked</option><option>Completed</option><option>Cancelled</option></Select><Select value={squad} onChange={(e)=>setSquad(e.target.value)} className="max-w-36"><option>Todos</option>{data.squads.map((s)=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></div><DataTable columns={columns} rows={filtered}/><div className="mt-4 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-[10px] text-amber-800"><CircleAlert size={15}/>Prazos anteriores à data de referência são destacados automaticamente.</div></Card></>
}
