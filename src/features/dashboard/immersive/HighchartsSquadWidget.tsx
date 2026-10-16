import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, SegmentedControl, Switch } from '@mantine/core'
import type Highcharts from 'highcharts/esm/highcharts.js'
import { ArrowLeft, ChevronRight, Table2 } from 'lucide-react'
import { formatBRL, formatPercent } from '../../../lib/utils/formatters'
import { HighchartsCanvas } from './HighchartsCanvas'
import { selectHighchartsMonthly, selectHighchartsView, type DashboardModel, type HighchartsScope, type HighchartsViewId, type HighchartsAnalysisMode } from './highchartsModel'
import '@mantine/core/styles/Switch.css'
import '@mantine/core/styles/SegmentedControl.css'
import '@mantine/core/styles/FloatingIndicator.css'

export default function HighchartsSquadWidget({ model, editing }: { model: DashboardModel; editing: boolean }) {
  const navigate = useNavigate()
  const [viewId, setViewId] = useState<HighchartsViewId>('monthly')
  const [analysis, setAnalysis] = useState<HighchartsAnalysisMode>('monthly')
  const [scope, setScope] = useState<HighchartsScope>({ level: 'squads' })
  const [forecast, setForecast] = useState(true)
  const [table, setTable] = useState(false)
  const [exportError, setExportError] = useState('')
  const view = useMemo(() => selectHighchartsView(model, scope), [model, scope])
  const monthly = useMemo(() => selectHighchartsMonthly(model, analysis), [model, analysis])
  const temporal = viewId === 'monthly'
  const cumulative = analysis === 'cumulative'
  const interaction = useRef({ view, editing, navigate })
  useEffect(() => { interaction.current = { view, editing, navigate } }, [view, editing, navigate])
  const options = useMemo<Highcharts.Options>(() => ({
    chart: {
      type: 'column', animation: false,
      scrollablePlotArea: { minWidth: Math.max(600, (temporal ? monthly?.length ?? 0 : view.rows.length) * 85), scrollPositionX: 0 },
    },
    title: { text: temporal ? `Planejado × Realizado · ${cumulative ? 'Acumulado' : 'Mensal'}` : view.title },
    subtitle: { text: temporal ? `${model.year} · Meta do programa: R$ 1,25 milhão/mês${model.filtered ? ' · Contribuição da seleção' : ''}` : `Colunas: ${view.annual ? 'realizado anual' : 'realizado no período'} · Linha: forecast anual · ${model.year}` },
    xAxis: { categories: temporal ? monthly?.map(row => row.month) ?? [] : view.rows.map(row => row.name), crosshair: true, title: { text: temporal ? 'Mês' : view.categoryLabel } },
    yAxis: [
      { softMin: 0, title: { text: 'Saving (R$)' }, labels: { formatter() { return formatBRL(Number(this.value), true) } } },
      ...(temporal ? [{ opposite: true, min: 0, softMax: 100, title: { text: 'Atingimento (%)' }, labels: { formatter(this: Highcharts.AxisLabelsFormatterContextObject) { return formatPercent(Number(this.value)) } }, plotLines: [{ value: 100, color: 'var(--highcharts-neutral-color-60)', width: 1, dashStyle: 'ShortDash' as const, label: { text: '100%' } }] }] : []),
    ],
    tooltip: { shared: true, headerFormat: '<b>{point.key}</b><br/>', pointFormatter() {
      if (this.y === null) return `${this.series.name}: indisponível<br/>`
      const percentage = this.series.options.id === 'hc-achievement'
      const value = percentage ? formatPercent(this.y ?? 0) : formatBRL(this.y ?? 0)
      const baseline = percentage ? `<br/>Base: ${formatBRL(Number(this.options.custom?.planned))} (${cumulative ? 'meta acumulada desde janeiro' : 'meta mensal do programa'})` : ''
      return `${this.series.name}: <b>${value}</b>${baseline}<br/>`
    } },
    accessibility: { enabled: true, description: temporal ? `Planejado e realizado ${cumulative ? 'acumulados desde janeiro' : 'por mês'}, com atingimento percentual da meta global do programa. Meses futuros não têm realizado disponível.` : `${view.title}. Clique em uma coluna ou ponto da linha para explorar squads, tipos e ideias. Use os filtros no cabeçalho para selecionar squads.` },
    plotOptions: {
      series: { animation: false, enableMouseTracking: !editing, cursor: editing || temporal ? 'default' : 'pointer', point: { events: { click() {
        const current = interaction.current
        if (current.editing) return
        const row = current.view.rows.find(item => item.id === this.options.custom?.rowId)
        if (row?.next) setScope(row.next)
        else if (row?.ideaId) current.navigate(`/ideas/${encodeURIComponent(row.ideaId)}`)
      } } } },
    },
    series: temporal ? [
      { id: 'hc-planned', type: 'column', name: cumulative ? 'Planejado acumulado (R$ · meta do programa)' : 'Planejado (R$ · meta mensal do programa)', data: monthly?.map(row => row.planned) ?? [] },
      { id: 'hc-actual', type: 'column', name: cumulative ? 'Realizado acumulado (R$)' : 'Realizado (R$)', data: monthly?.map(row => row.actual) ?? [] },
      { id: 'hc-achievement', type: 'line', yAxis: 1, name: cumulative ? 'Atingimento acumulado (% · realizado ÷ planejado acumulados)' : 'Atingimento mensal (% · realizado ÷ meta mensal)', data: monthly?.map(row => ({ y: row.achievement, custom: { planned: row.planned } })) ?? [] },
    ] : [
      { id: 'hc-actual', type: 'column', name: view.annual ? 'Realizado anual' : 'Realizado no período', data: view.rows.map(row => ({ name: row.name, y: row.actual, custom: { rowId: row.id } })) },
      { id: 'hc-forecast', type: 'line', name: 'Forecast anual', visible: forecast, data: view.rows.map(row => ({ name: row.name, y: row.forecast, custom: { rowId: row.id } })), events: { show() { setForecast(true) }, hide() { setForecast(false) } } },
    ],
    exporting: {
      enabled: !editing, local: true, fallbackToExportServer: false,
      filename: `cost-reduction-${model.year}-${temporal ? analysis : view.scope.level}`,
      sourceWidth: 1600, sourceHeight: 800, showTable: table,
      csv: { itemDelimiter: ';', decimalPoint: ',' },
      buttons: { contextButton: { menuItems: ['downloadPNG', 'downloadJPEG', 'downloadSVG', 'separator', 'viewData', 'downloadCSV', 'separator', 'printChart'] } },
      error() { setExportError('Não foi possível exportar neste navegador. Tente baixar SVG pelo menu do gráfico.') },
    },
    lang: {
      locale: 'pt-BR', contextButtonTitle: 'Opções do gráfico', downloadPNG: 'Baixar PNG', downloadJPEG: 'Baixar JPEG', downloadSVG: 'Baixar SVG', downloadCSV: 'Baixar CSV', viewData: 'Ver tabela de dados', hideData: 'Ocultar tabela de dados', printChart: 'Imprimir gráfico', exportData: { categoryHeader: temporal ? 'Mês' : view.categoryLabel },
      accessibility: { chartContainerLabel: '{title}. Gráfico interativo Highcharts.', exporting: { chartMenuLabel: 'Opções do gráfico', menuButtonLabel: 'Opções do gráfico' } },
    },
    credits: { enabled: true },
  }), [view, model.year, model.filtered, editing, forecast, table, temporal, monthly, analysis, cumulative])

  return <div className="immersive-highcharts">
    <div className="immersive-highcharts-controls">
      <SegmentedControl aria-label="Visão Highcharts" value={viewId} onChange={value => setViewId(value as HighchartsViewId)} disabled={editing} data={[{ value: 'monthly', label: 'Evolução mensal' }, { value: 'squads', label: 'Por squad' }]}/>
      {temporal && <SegmentedControl aria-label="Análise temporal" value={analysis} onChange={value => setAnalysis(value as HighchartsAnalysisMode)} disabled={editing} data={[{ value: 'monthly', label: 'Mensal' }, { value: 'cumulative', label: 'Acumulada' }]}/>}
      {!temporal && <nav aria-label="Detalhamento do Highcharts" className="immersive-highcharts-breadcrumbs">
        <Button variant={view.scope.level === 'squads' ? 'light' : 'subtle'} disabled={editing} onClick={() => setScope({ level: 'squads' })}>Todos os squads</Button>
        {view.scope.level !== 'squads' && <><ChevronRight size={14}/><Button variant="subtle" disabled={editing} onClick={() => setScope({ level: 'types', squadId: view.squad!.id })}>{view.squad?.name}</Button></>}
        {view.scope.level === 'ideas' && <><ChevronRight size={14}/><span>{view.scope.ideaType}</span></>}
      </nav>}
      {!temporal && <Switch label="Mostrar linha de forecast" size="xs" checked={forecast} onChange={event => setForecast(event.currentTarget.checked)} disabled={editing}/>}
      <Button variant="default" leftSection={<Table2 size={14}/>} disabled={editing} onClick={() => setTable(value => !value)}>{table ? 'Ocultar tabela' : 'Ver tabela'}</Button>
      {!temporal && view.scope.level !== 'squads' && <Button variant="subtle" leftSection={<ArrowLeft size={14}/>} disabled={editing} onClick={() => setScope(view.scope.level === 'ideas' ? { level: 'types', squadId: view.scope.squadId } : { level: 'squads' })}>Voltar um nível</Button>}
    </div>
    <p className="immersive-highcharts-help">{temporal ? `Colunas: planejado e realizado ${cumulative ? 'acumulados desde janeiro' : 'de cada mês'}. Linha: realizado ÷ meta ${cumulative ? 'acumulados' : 'mensal'} × 100. A meta do programa permanece global com filtros.` : 'Selecione squads nos filtros acima. Clique nas colunas ou nos pontos da linha: squad → tipo → ideia.'} O menu ☰ permite baixar PNG e abrir a tabela.</p>
    {exportError && <p role="alert" className="immersive-highcharts-error">{exportError}</p>}
    {temporal && monthly === null ? <div className="immersive-empty">Sem detalhamento mensal disponível</div> : temporal ? monthly?.length ? <div className="immersive-highcharts-output" inert={editing}><HighchartsCanvas key="monthly" options={options} editing={editing} onTableChange={setTable}/></div> : <div className="immersive-empty">Nenhum mês disponível neste período.</div> : view.rows.length ? <div className="immersive-highcharts-output" inert={editing}><HighchartsCanvas key={JSON.stringify(view.scope)} options={options} editing={editing} onTableChange={setTable}/></div> : <div className="immersive-empty">Nenhuma ideia para esta seleção. Ajuste ou limpe os filtros.</div>}
  </div>
}
