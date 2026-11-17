import { AnnualCreditCard } from '../../components/charts/AnnualCreditCard'
import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowLeft, Award, CalendarDays, CheckCircle2, ChevronRight, Lightbulb, ListTodo, Target, TrendingUp, UserRound, Users } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { LoadingState, ErrorState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card, CardHeader } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { KPICard } from '../../components/ui/KPICard'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { SquadDirectory } from '../../components/watermelon-ui/SquadDirectory'
import { formatBRL, formatDate, monthNames } from '../../lib/utils/formatters'
import type { Idea, ProgramAction, SquadMember } from '../../types/domain'
import { SquadMembersEditor } from './SquadMembersEditor'
import { activeProviderName } from '../../repositories'

export function SquadsPage() {
  const { data, loading } = useAppData()
  const navigate = useNavigate()
  if (loading) return <LoadingState label="Carregando Squads…"/>
  if (!data) return <ErrorState message="Dados de Squads indisponíveis."/>
  const ranking = [...data.squads].sort((a,b) => b.saving - a.saving)
  return <><PageHeader eyebrow={`${data.squads.length} grupos multidisciplinares`} title="Squads" description="Visão geral das equipes, pessoas e resultados do programa de redução de custos."/>
    <AnnualCreditCard data={data}/>{activeProviderName!=='supabase'&&<SquadMembersEditor/>}
    <div className="dashboard-grid equal"><Card className="!p-4"><CardHeader title="Ranking por saving aprovado" subtitle="Resultado acumulado do programa"/><div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">{ranking.map((squad,index) => <button key={squad.id} onClick={() => navigate(`/squads/${squad.id}`)} className="flex w-full items-center gap-2 rounded-xl border border-slate-100 p-2 text-left transition-colors hover:border-sky-100 hover:bg-sky-50/50"><span className={`grid size-7 shrink-0 place-items-center rounded-lg text-[10px] font-black ${index < 3 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>{index+1}º</span><div className="min-w-0 flex-1"><strong className="block truncate text-[10px] text-slate-700">{squad.name}</strong><small className="text-[8px] text-slate-400">{squad.members.filter((member)=>member.active).length} pessoas · {squad.ideasCount} ideias</small></div><strong className="whitespace-nowrap text-[9px] text-slate-700">{formatBRL(squad.saving,true)}</strong><ChevronRight size={12} className="shrink-0 text-slate-400"/></button>)}</div></Card>
      <Card className="!p-4"><CardHeader title="Saving por Squad" subtitle="Comparativo dos grupos ativos"/><div className="chart-body !h-[255px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={ranking} layout="vertical" margin={{left:4,right:20}}><CartesianGrid stroke="#edf1f5" horizontal={false}/><XAxis type="number" tickFormatter={(value:number)=>`${(value/1e6).toFixed(1)}M`} tick={{fontSize:9}} axisLine={false}/><YAxis type="category" dataKey="name" width={70} tick={{fontSize:9}} axisLine={false}/><Tooltip formatter={(value)=>formatBRL(Number(value))}/><Bar dataKey="saving" fill="#0066b3" radius={[0,5,5,0]} barSize={14}/></BarChart></ResponsiveContainer></div></Card></div>
    <SquadDirectory squads={data.squads} onSelectSquad={(squad) => navigate(`/squads/${squad.id}`)} />
  </>
}

export function SquadDetailPage() {
  const { squadId } = useParams()
  const { data, loading } = useAppData()
  const navigate = useNavigate()
  const squad = data?.squads.find((item)=>item.id===squadId)
  const ideas = data?.ideas.filter((item)=>item.squadId===squadId) ?? []
  const actions = data?.actions.filter((item)=>item.squadId===squadId) ?? []
  const meetings = data?.meetings.filter((item)=>item.squadId===squadId) ?? []
  const performanceData = useMemo(() => monthNames.slice(0,8).map((month,index)=>({month,planned:105000+index*12000,actual:Math.round((squad?.saving??0)/8*(.72+(index%4)*.09))})),[squad])
  if (loading) return <LoadingState/>
  if (!squad) return <ErrorState message="Squad não encontrado."/>
  const memberColumns:Column<SquadMember>[]=[
    {key:'name',header:'Participante',render:(member)=><div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-sky-50 text-sky-700"><UserRound size={13}/></span><div><div className="table-primary">{member.name}</div><div className="table-secondary">{member.role}</div></div></div>},
    {key:'department',header:'Departamento',render:(member)=>member.department},{key:'joined',header:'Entrada',render:(member)=>formatDate(member.joinedAt)},{key:'status',header:'Status',render:()=><Badge tone="green">Ativo</Badge>},
  ]
  const ideaColumns:Column<Idea>[]=[{key:'idea',header:'Ideia',render:(idea)=><div><div className="table-primary">{idea.title}</div><div className="table-secondary">{idea.mbiId??'MBI pendente'}</div></div>},{key:'status',header:'Status',render:(idea)=><Badge>{idea.status}</Badge>},{key:'owner',header:'Responsável',render:(idea)=>idea.owner},{key:'saving',header:'Saving',className:'text-right',render:(idea)=>formatBRL(idea.expectedSaving,true)}]
  const actionColumns:Column<ProgramAction>[]=[{key:'action',header:'Ação',render:(action)=><div className="table-primary">{action.description}</div>},{key:'owner',header:'Responsável',render:(action)=>action.owner},{key:'due',header:'Prazo',render:(action)=>formatDate(action.dueDate)},{key:'status',header:'Status',render:(action)=><Badge>{action.status}</Badge>}]
  return <><div className="mb-4"><Button variant="ghost" onClick={()=>navigate('/squads')}><ArrowLeft size={15}/>Voltar para Squads</Button></div><div className="detail-hero"><div className="detail-meta"><Badge tone="blue">Squad ativo</Badge><span className="text-[10px] text-slate-500">{squad.departments.join(' · ')}</span></div><h1>{squad.name}</h1><p>Liderado por {squad.leader}. Grupo multidisciplinar com {squad.members.length} participantes ativos.</p></div>
    <AnnualCreditCard data={data!} squadId={squad.id}/><div className="kpi-grid"><KPICard label="Meta" value={formatBRL(squad.target,true)} hint="meta anual" icon={Target}/><KPICard label="Saving" value={formatBRL(squad.saving,true)} hint={`${squad.performance}% da meta`} icon={TrendingUp} tone="green"/><KPICard label="Ideias" value={String(ideas.length)} hint={`${squad.approvedCount} aprovadas`} icon={Lightbulb}/><KPICard label="Implementadas" value={String(squad.implementedCount)} hint="LI5" icon={CheckCircle2} tone="green"/><KPICard label="Ações abertas" value={String(actions.filter((a)=>!['Completed','Cancelled'].includes(a.status)).length)} hint={`${meetings.length} reuniões`} icon={ListTodo} tone="amber"/></div>
    <div className="dashboard-grid"><Card><CardHeader title="Performance mensal" subtitle="Planned × Actual do Squad"/><div className="chart-body"><ResponsiveContainer width="100%" height="100%"><LineChart data={performanceData}><CartesianGrid stroke="#edf1f5" vertical={false}/><XAxis dataKey="month" tick={{fontSize:9}} axisLine={false}/><YAxis tickFormatter={(v:number)=>`${Math.round(v/1000)}k`} tick={{fontSize:9}} axisLine={false}/><Tooltip formatter={(value)=>formatBRL(Number(value))}/><Line dataKey="planned" name="Planned" stroke="#9aa9b8" strokeDasharray="4 4"/><Line dataKey="actual" name="Actual" stroke="#0066b3" strokeWidth={2.5}/></LineChart></ResponsiveContainer></div></Card><Card><CardHeader title="Resumo do grupo"/><div className="info-list"><div><span>Posição no ranking</span><strong className="flex items-center gap-1"><Award size={14}/> {([...data!.squads].sort((a,b)=>b.saving-a.saving).findIndex((item)=>item.id===squad.id)+1)}º lugar</strong></div><div><span>Reuniões</span><strong className="flex items-center gap-1"><CalendarDays size={14}/>{meetings.length}</strong></div><div><span>Departamentos</span><strong>{squad.departments.length}</strong></div><div><span>Membros ativos</span><strong className="flex items-center gap-1"><Users size={14}/>{squad.members.length}</strong></div></div></Card></div>
    {activeProviderName!=='supabase'?<SquadMembersEditor squadCode={squad.id.replace('squad-','').padStart(2,'0')}/>:<Card className="mb-4"><CardHeader title="Membros" subtitle="Composição atual e histórico de entrada"/><DataTable columns={memberColumns} rows={squad.members}/></Card>}
    <Card className="mb-4"><CardHeader title="Ideias do Squad" subtitle="Portfólio vinculado"/><DataTable columns={ideaColumns} rows={ideas} onRowClick={(idea)=>navigate(`/ideas/${idea.id}`)}/></Card>
    <Card><CardHeader title="Ações e pendências" subtitle="Follow-up operacional"/><DataTable columns={actionColumns} rows={actions}/></Card></>
}
