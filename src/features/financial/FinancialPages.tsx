import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CircleDollarSign, Sigma, TrendingUp } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { LoadingState, ErrorState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card, CardHeader } from '../../components/ui/Card'
import { ChartCard } from '../../components/charts/ChartCard'
import { formatBRL } from '../../lib/utils/formatters'

export { default as McePage } from '../mce/McePage'

function tabFromPath(path: string) { return path.split('/')[2] ?? 'forecast' }

export function SavingsPage() {
  const { data, loading } = useAppData()
  const location = useLocation()
  const navigate = useNavigate()
  const tab = tabFromPath(location.pathname)
  const squadData = useMemo(() => data?.squads.map((squad) => ({
    name: squad.name,
    expected: data.ideas.filter((idea) => idea.squadId === squad.id).reduce((sum, idea) => sum + idea.expectedSaving, 0),
    forecast: data.ideas.filter((idea) => idea.squadId === squad.id).reduce((sum, idea) => sum + idea.forecastSaving, 0),
    actual: data.ideas.filter((idea) => idea.squadId === squad.id).reduce((sum, idea) => sum + idea.actualSaving, 0),
  })) ?? [], [data])
  if (loading) return <LoadingState />
  if (!data) return <ErrorState message="Dados de Savings indisponíveis." />

  const now = new Date()
  const reportYear = data.year ?? now.getFullYear()
  const throughMonth = reportYear === now.getFullYear() ? now.getMonth() + 1 : reportYear < now.getFullYear() ? 12 : 0
  const annualForecast = data.monthlySavings.reduce((sum, month) => sum + month.forecast, 0)
  const actual = data.monthlySavings.filter((month) => month.monthNumber <= throughMonth).reduce((sum, month) => sum + month.actual, 0)
  const annualTarget = data.squads.reduce((sum, squad) => sum + squad.target, 0)

  return <>
    <PageHeader eyebrow="Consolidação financeira" title={tab === 'actual' ? 'Saving Actual' : 'Saving Forecast'} description="Consolidação por ideia, Squad, departamento, mês, ano e programa." />
    <div className="tabs mb-4">{[['forecast', 'Forecast'], ['actual', 'Actual']].map(([id, label]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => navigate(`/savings/${id}`)}>{label}</button>)}</div>
    <div className="stat-strip">
      <div><span>Expected Saving</span><strong>{formatBRL(data.ideas.reduce((sum, idea) => sum + idea.expectedSaving, 0), true)}</strong></div>
      <div><span>Forecast anual</span><strong>{formatBRL(annualForecast, true)}</strong></div>
      <div><span>Actual YTD</span><strong>{formatBRL(actual, true)}</strong></div>
      <div><span>Meta {reportYear}</span><strong>{formatBRL(annualTarget, true)}</strong></div>
    </div>
    <div className="dashboard-grid equal">
      <ChartCard title="Evolução mensal" subtitle={tab === 'actual' ? 'Realizado e acumulado' : 'Expected, Forecast e Target'}><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data.monthlySavings}><CartesianGrid stroke="#edf1f5" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 9 }} axisLine={false} /><YAxis tickFormatter={(value: number) => `${(value / 1e6).toFixed(1)}M`} tick={{ fontSize: 9 }} axisLine={false} /><Tooltip formatter={(value) => formatBRL(Number(value))} />{tab === 'actual' ? <><Bar dataKey="actual" name="Actual" fill="#0066b3" /><Area dataKey="cumulativeActual" name="Acumulado" fill="#dcecf8" stroke="#00aad2" /></> : <><Area dataKey="expected" name="Expected" fill="#edf2f6" stroke="#91a2b2" /><Line dataKey="forecast" name="Forecast" stroke="#0066b3" strokeWidth={2} /><Line dataKey="target" name="Target" stroke="#d19a37" strokeDasharray="4 4" /></>}</ComposedChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Consolidação por Squad" subtitle="Expected × Forecast × Actual"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={squadData}><CartesianGrid stroke="#edf1f5" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 8 }} axisLine={false} /><YAxis tickFormatter={(value: number) => `${(value / 1e6).toFixed(1)}M`} tick={{ fontSize: 9 }} axisLine={false} /><Tooltip formatter={(value) => formatBRL(Number(value))} /><Legend wrapperStyle={{ fontSize: 9 }} /><Bar dataKey="expected" name="Expected" fill="#aebdca" /><Bar dataKey="forecast" name="Forecast" fill="#00aad2" /><Bar dataKey="actual" name="Actual" fill="#0066b3" /></ComposedChart></ResponsiveContainer></ChartCard>
    </div>
    <Card><CardHeader title="Conceitos financeiros" subtitle="Definições preservadas em toda a arquitetura" /><div className="grid gap-3 md:grid-cols-3"><div className="rounded-xl border border-slate-200 p-4"><Sigma size={18} className="text-slate-500" /><h3 className="mt-3 text-xs font-bold text-slate-700">Expected Saving</h3><p className="mt-1 text-[10px] leading-5 text-slate-500">Economia anual inicialmente estimada e sustentada pela memória de cálculo.</p></div><div className="rounded-xl border border-sky-200 bg-sky-50 p-4"><TrendingUp size={18} className="text-sky-700" /><h3 className="mt-3 text-xs font-bold text-sky-800">Forecast Saving</h3><p className="mt-1 text-[10px] leading-5 text-sky-700">Projeção conforme data de implementação, volumes planejados e janela aplicável.</p></div><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><CircleDollarSign size={18} className="text-emerald-700" /><h3 className="mt-3 text-xs font-bold text-emerald-800">Actual Saving</h3><p className="mt-1 text-[10px] leading-5 text-emerald-700">Resultado calculado com volumes efetivamente realizados no período.</p></div></div></Card>
  </>
}
