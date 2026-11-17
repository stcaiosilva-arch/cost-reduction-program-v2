import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarClock, CheckCircle2, CircleAlert, Lightbulb, ListTodo, Sparkles, TrendingUp, Users } from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { useAppData } from '../../app/providers/DataProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { Badge } from '../../components/ui/Badge'
import { Card, CardHeader } from '../../components/ui/Card'
import { KPICard } from '../../components/ui/KPICard'
import { isApprovedIdeaStatus } from '../../lib/ideaStatus'
import { isMemberIdea, resolveOwnerProfileId } from '../../lib/memberIdeas'
import { formatBRL, formatDate } from '../../lib/utils/formatters'
import type { Idea, ProgramAction } from '../../types/domain'

const finished = new Set(['Completed', 'Cancelled'])
const isOpen = (action: ProgramAction) => !finished.has(action.status)
const lastMovement = (idea: Idea) => [...idea.history].sort((a, b) => b.date.localeCompare(a.date))[0]

export default function MyContributionPage() {
  const { profile } = useAuth()
  const { data, loading, error, reload } = useAppData()
  const [year, setYear] = useState('all')
  const [stage, setStage] = useState('all')
  const [search, setSearch] = useState('')

  const allMine = useMemo(() => data && profile ? data.ideas.filter((idea) => isMemberIdea(data, idea, profile)) : [], [data, profile])
  const years = useMemo(() => [...new Set(allMine.map((idea) => idea.createdAt.slice(0, 4)).filter((value) => /^\d{4}$/.test(value)))].sort().reverse(), [allMine])

  if (loading) return <LoadingState label="Preparando sua contribuição…" />
  if (error || !data) return <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()} />
  if (!profile || profile.role !== 'SQUAD_MEMBER' || !profile.squadId) return <ErrorState message="Área disponível apenas para membros vinculados a um squad." />

  const squad = data.squads.find((item) => item.id === profile.squadId)
  const mine = allMine.filter((idea) => year === 'all' || idea.createdAt.startsWith(year))
  const squadIdeas = data.ideas.filter((idea) => idea.squadId === profile.squadId && (year === 'all' || idea.createdAt.startsWith(year)))
  const myActions = data.actions.filter((action) => action.squadId === profile.squadId && resolveOwnerProfileId(data, action.squadId, action.owner) === profile.id)
  const openActions = myActions.filter(isOpen)
  const today = new Date().toISOString().slice(0, 10)
  const attention = [
    ...openActions.filter((action) => action.status === 'Blocked' || action.dueDate < today).map((action) => ({ id: `action-${action.id}`, title: action.description, note: action.status === 'Blocked' ? 'Ação bloqueada' : `Ação vencida em ${formatDate(action.dueDate)}`, to: '/actions' })),
    ...mine.filter((idea) => !['Implementadas (LI5)', 'Rejeitadas (LI6)'].includes(idea.status) && idea.plannedImplementation && idea.plannedImplementation < today).map((idea) => ({ id: `idea-${idea.id}`, title: idea.title, note: `Implementação prevista para ${formatDate(idea.plannedImplementation)}`, to: `/ideas/${idea.id}` })),
  ].slice(0, 5)
  const approved = mine.filter((idea) => isApprovedIdeaStatus(idea.status))
  const implemented = mine.filter((idea) => idea.status === 'Implementadas (LI5)')
  const share = squadIdeas.length ? Math.round(mine.length / squadIdeas.length * 100) : 0
  const approvedSaving = approved.reduce((sum, idea) => sum + idea.approvedSaving, 0)
  const visible = mine.filter((idea) => (stage === 'all' || idea.status === stage) && `${idea.title} ${idea.mbiId ?? ''}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))).sort((a, b) => (lastMovement(b)?.date ?? b.createdAt).localeCompare(lastMovement(a)?.date ?? a.createdAt))

  return <div className="space-y-5">
    <header className="relative overflow-hidden rounded-[28px] bg-[#002c5f] px-6 py-7 text-white shadow-[0_18px_45px_rgba(0,44,95,.18)] sm:px-8 sm:py-9">
      <div className="pointer-events-none absolute -right-20 -top-28 size-72 rounded-full bg-sky-400/15 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div><span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-sky-200"><Sparkles size={14} /> Seu espaço no programa</span><h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Minha contribuição</h1><p className="mt-2 max-w-xl text-sm text-sky-100">Acompanhe suas ideias, veja o que precisa avançar e entenda sua participação no {squad?.name ?? 'squad'}.</p></div>
        <Link to="/ideas/new" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-xs font-bold text-[#002c5f] shadow-sm transition hover:bg-sky-50">Nova ideia <ArrowRight size={15} /></Link>
      </div>
    </header>

    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-extrabold text-slate-800">Seu panorama</h2><p className="text-xs text-slate-500">Ideias sob sua responsabilidade {year === 'all' ? 'em todos os anos' : `criadas em ${year}`}. As ações mostram o histórico completo.</p></div><label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Ano <select className="input min-w-32" aria-label="Filtrar ano" value={year} onChange={(event) => setYear(event.target.value)}><option value="all">Todos</option>{years.map((value) => <option key={value} value={value}>{value}</option>)}</select></label></div>
    <div className="kpi-grid"><KPICard label="Minhas ideias" value={String(mine.length)} hint="sob sua responsabilidade" icon={Lightbulb} /><KPICard label="Aprovadas ou implementadas" value={String(approved.length)} hint={`${implemented.length} implementadas`} icon={CheckCircle2} tone="green" /><KPICard label="Ações em aberto" value={String(openActions.length)} hint={`${myActions.filter((action) => action.status === 'Completed').length} concluídas no histórico`} icon={ListTodo} tone={openActions.length ? 'amber' : 'blue'} /><KPICard label="Saving aprovado" value={formatBRL(approvedSaving, true)} hint="das ideias sob sua responsabilidade" icon={TrendingUp} tone="green" /></div>

    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
      <Card><CardHeader title="Sua participação no squad" subtitle={squad?.name ?? 'Seu squad'} /><div className="flex items-end justify-between gap-4"><div><span className="text-[11px] font-semibold text-slate-500">Ideias sob sua responsabilidade</span><p className="mt-1 text-3xl font-black text-[#002c5f]">{mine.length}<span className="ml-1 text-base font-semibold text-slate-400">/ {squadIdeas.length}</span></p></div><span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-extrabold text-sky-800">{share}% das ideias</span></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Participação nas ideias do squad" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-[#00aad2]" style={{ width: `${share}%` }} /></div><div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600"><span className="inline-flex items-center gap-1.5"><Users size={14} /> {squadIdeas.length} ideias do squad</span><span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} /> {myActions.filter((action) => action.status === 'Completed').length} ações suas concluídas</span></div><p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">O saving mostra o valor das ideias sob sua responsabilidade; não representa um crédito financeiro individual. Os valores não são somados à meta pessoal.</p></Card>
      <Card><CardHeader title="Pontos de atenção" subtitle="Pendências ligadas às suas ideias e ações" />{attention.length ? <div className="space-y-2">{attention.map((item) => <Link key={item.id} to={item.to} className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/60 p-3 transition hover:bg-amber-50"><CircleAlert size={17} className="shrink-0 text-amber-600" /><span className="min-w-0 flex-1"><strong className="block truncate text-xs text-slate-800">{item.title}</strong><small className="text-[10px] text-amber-800">{item.note}</small></span><ArrowRight size={15} className="shrink-0 text-slate-400" /></Link>)}</div> : <div className="flex min-h-28 flex-col items-center justify-center text-center"><CheckCircle2 size={24} className="text-emerald-500" /><strong className="mt-2 text-xs text-slate-700">Nenhuma pendência urgente</strong><p className="mt-1 text-[11px] text-slate-500">Continue acompanhando o andamento das suas ideias.</p></div>}</Card>
    </div>

    <Card><CardHeader title="Minhas ideias" subtitle="Etapa atual e última movimentação registrada" action={<Link to="/ideas" className="card-link">Banco de ideias <ArrowRight size={13} /></Link>} /><div className="mb-4 flex flex-col gap-2 sm:flex-row"><input className="input min-w-0 flex-1" aria-label="Buscar minhas ideias" placeholder="Buscar título ou MBI" value={search} onChange={(event) => setSearch(event.target.value)} /><select className="input sm:w-56" aria-label="Filtrar etapa" value={stage} onChange={(event) => setStage(event.target.value)}><option value="all">Todas as etapas</option>{['Brainstorm (LI1)', 'Registrada (LI2)', 'Com Saving Estimado (LI3)', 'Aprovadas (LI4)', 'Implementadas (LI5)', 'Rejeitadas (LI6)'].map((value) => <option key={value}>{value}</option>)}</select></div>
      {visible.length ? <div className="divide-y divide-slate-100">{visible.map((idea) => { const movement = lastMovement(idea); return <Link key={idea.id} to={`/ideas/${idea.id}`} className="group flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><Lightbulb size={18} /></span><span className="min-w-0 flex-1"><strong className="block text-sm text-slate-800 transition group-hover:text-sky-700">{idea.title}</strong><small className="mt-1 block text-[11px] text-slate-500">{idea.mbiId ?? 'MBI pendente'} · {movement ? `Última movimentação: ${formatDate(movement.date)}` : `Criada em ${formatDate(idea.createdAt)}`}</small></span><span className="flex items-center gap-3 sm:justify-end"><Badge>{idea.status}</Badge><ArrowRight size={15} className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-sky-700" /></span></Link> })}</div> : <div className="flex min-h-40 flex-col items-center justify-center text-center"><CalendarClock size={26} className="text-slate-300" /><strong className="mt-2 text-sm text-slate-700">Nenhuma ideia neste filtro</strong><p className="mt-1 max-w-sm text-xs text-slate-500">Suas ideias aparecem aqui quando você é identificado como responsável no squad.</p></div>}</Card>
  </div>
}
