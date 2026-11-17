import { AnnualCreditCard } from '../../components/charts/AnnualCreditCard'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertCircle, ArrowRight, CircleDollarSign, FilePlus2, Goal, LayoutDashboard, Lightbulb, RefreshCw, Target, TrendingUp } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { ChartCard } from '../../components/charts/ChartCard'
import { Card, CardHeader } from '../../components/ui/Card'
import { KPICard } from '../../components/ui/KPICard'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { formatBRL, formatPercent, formatShortDate } from '../../lib/utils/formatters'
import { SAVING_ESTIMATED_IDEA_STATUS } from '../../lib/ideaStatus'
import { Can } from '../../components/auth/RoleGuard'

const colors = ['#0066b3', '#00aad2', '#5f80a2']

export default function DashboardPage() {
  const { data, loading, error, reload } = useAppData()
  const navigate = useNavigate()
  const [range, setRange] = useState<'ytd' | 'year'>('ytd')
  const metrics = useMemo(() => {
    if (!data) return null
    const currentMonth = Math.min(new Date().getMonth() + 1, 12)
    const ytd = data.monthlySavings.filter((row) => row.monthNumber <= currentMonth)
    const target = data.monthlySavings.reduce((sum, row) => sum + row.target, 0)
    const forecast = data.monthlySavings.reduce((sum, row) => sum + row.forecast, 0)
    const actual = ytd.reduce((sum, row) => sum + row.actual, 0)
    return { target, forecast, actual, gap: Math.max(target - forecast, 0) }
  }, [data])
  const ideaTypes = useMemo(() => data ? ['Package', 'Parts', 'Process'].map((name) => ({ name, value: data.ideas.filter((idea) => idea.type === name).length })) : [], [data])
  if (loading) return <LoadingState label="Preparando visão executiva…"/>
  if (error || !data || !metrics) return <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()}/>

  const chartData = range === 'ytd' ? data.monthlySavings.filter((row) => row.monthNumber <= new Date().getMonth() + 1) : data.monthlySavings
  const ranking = [...data.squads].sort((a, b) => b.saving - a.saving)
  const attention = [
    ...data.ideas.filter((idea) => idea.status === SAVING_ESTIMATED_IDEA_STATUS).map((idea) => ({ id: `validation-${idea.id}`, title: idea.title, meta: `${idea.mbiId ?? 'MBI pendente'} · saving estimado aguardando aprovação`, tone: 'amber' as const, to: `/ideas/${idea.id}` })),
    ...data.ideas.filter((idea) => !idea.mbiId).map((idea) => ({ id: `mbi-${idea.id}`, title: idea.title, meta: 'MBI pendente · vincule assim que possível', tone: 'red' as const, to: `/ideas/${idea.id}` })),
    ...data.actions.filter((action) => action.status === 'Blocked' || (!['Completed', 'Cancelled'].includes(action.status) && action.dueDate < new Date().toISOString().slice(0, 10))).map((action) => ({ id: `action-${action.id}`, title: action.description, meta: `${action.owner} · vence ${formatShortDate(action.dueDate)}`, tone: 'red' as const, to: '/actions' })),
  ].slice(0, 7)
  const recentIdeas = [...data.ideas].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)

  return <>
    <div className="page-header"><div><span className="eyebrow">Visão executiva · {data.year??new Date().getFullYear()}</span><h1>Cost Reduction Overview</h1><p>Acompanhe savings, portfólio e pontos que exigem decisão.</p></div><div className="page-actions">
      <select className="input dashboard-range" aria-label="Período do dashboard" value={range} onChange={(event) => setRange(event.target.value as 'ytd' | 'year')}><option value="ytd">Ano até o momento</option><option value="year">Ano completo</option></select>
      <Button variant="secondary" onClick={() => void reload()}><RefreshCw size={15}/>Atualizar</Button><Button variant="secondary" onClick={() => {
        const request = document.documentElement.requestFullscreen?.()
        if (request) void request.catch(() => undefined)
        navigate('/dashboard/immersive')
      }}><LayoutDashboard size={15}/>Modo dashboard</Button><Can perform="canCreateIdea"><Button onClick={() => navigate('/ideas/new')}><FilePlus2 size={15}/>Nova ideia</Button></Can>
    </div></div>
    <AnnualCreditCard data={data}/><div className="kpi-grid executive-kpis">
      <KPICard label="Saving Target" value={formatBRL(metrics.target, true)} hint={`meta anual ${data.year??new Date().getFullYear()}`} icon={Target}/>
      <KPICard label="Saving Forecast" value={formatBRL(metrics.forecast, true)} hint={`${formatPercent(metrics.target ? metrics.forecast / metrics.target * 100 : 0)} da meta`} icon={TrendingUp} tone="blue"/>
      <KPICard label="Saving Actual YTD" value={formatBRL(metrics.actual, true)} hint="resultado acumulado" icon={CircleDollarSign} tone="green"/>
      <KPICard label="Gap do Forecast" value={formatBRL(metrics.gap, true)} hint="para a meta anual" icon={Goal} tone={metrics.gap > 0 ? 'amber' : 'green'}/>
    </div>
    <div className="dashboard-focus-grid">
      <ChartCard title="Target × Forecast × Actual" subtitle={range === 'ytd' ? 'Saving acumulado até o mês atual' : 'Projeção anual completa'}>
        <ResponsiveContainer width="100%" height="100%"><ComposedChart data={chartData} margin={{ top: 5, right: 8, left: -8, bottom: 0 }}><CartesianGrid stroke="#edf1f5" vertical={false}/><XAxis dataKey="month" tick={{ fontSize: 10, fill: '#768597' }} axisLine={false} tickLine={false}/><YAxis tickFormatter={(value: number) => `${(value / 1e6).toFixed(1)}M`} tick={{ fontSize: 9, fill: '#768597' }} axisLine={false} tickLine={false}/><Tooltip formatter={(value) => formatBRL(Number(value))}/><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10 }}/><Bar dataKey="actual" name="Actual" fill="#0066b3" radius={[4,4,0,0]} barSize={20}/><Line dataKey="forecast" name="Forecast" stroke="#00aad2" strokeWidth={2.2} dot={{ r: 2 }}/><Line dataKey="target" name="Target" stroke="#98a8b8" strokeDasharray="5 5" dot={false}/></ComposedChart></ResponsiveContainer>
      </ChartCard>
      <Card className="attention-card"><CardHeader title="Pendências que exigem atenção" subtitle="Validações, MBI e ações críticas" action={<Link to="/actions" className="card-link">Ver central</Link>}/>
        <div className="attention-list">{attention.length ? attention.map((item) => <Link to={item.to} key={item.id}><span className={`attention-icon ${item.tone}`}><AlertCircle size={15}/></span><div><strong>{item.title}</strong><small>{item.meta}</small></div><ArrowRight size={14}/></Link>) : <div className="attention-empty">Nenhuma pendência crítica no período.</div>}</div>
      </Card>
    </div>
    <div className="dashboard-grid equal">
      <ChartCard title="Performance por Squad" subtitle="Saving aprovado no programa">
        <ResponsiveContainer width="100%" height="100%"><ComposedChart layout="vertical" data={ranking} margin={{ top: 0, right: 20, left: 2, bottom: 0 }}><CartesianGrid stroke="#edf1f5" horizontal={false}/><XAxis type="number" tickFormatter={(value: number) => `${(value / 1e6).toFixed(1)}M`} tick={{ fontSize: 9 }} axisLine={false} tickLine={false}/><YAxis type="category" dataKey="name" width={72} tick={{ fontSize: 9 }} axisLine={false} tickLine={false}/><Tooltip formatter={(value) => formatBRL(Number(value))}/><Bar dataKey="saving" name="Saving" fill="#0066b3" radius={[0,5,5,0]} barSize={14}/></ComposedChart></ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Portfólio por tipo" subtitle="Distribuição das ideias">
        <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={ideaTypes} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3}>{ideaTypes.map((_entry, index) => <Cell key={index} fill={colors[index]}/>)}</Pie><Tooltip/><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10 }}/></PieChart></ResponsiveContainer>
      </ChartCard>
    </div>
    <Card><CardHeader title="Ideias recentes" subtitle="Últimos registros do banco mestre" action={<Link to="/ideas" className="card-link">Ver todas</Link>}/><div className="recent-ideas">{recentIdeas.map((idea) => <Link to={`/ideas/${idea.id}`} key={idea.id}><span className="recent-idea-icon"><Lightbulb size={15}/></span><div><strong>{idea.title}</strong><small>{idea.mbiId ?? 'MBI pendente'} · {idea.owner}</small></div><Badge>{idea.status}</Badge><b>{formatBRL(idea.expectedSaving, true)}</b></Link>)}</div></Card>
  </>
}
