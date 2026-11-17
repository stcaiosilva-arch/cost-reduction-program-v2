import type { ReportFilterRequest } from '../../types/domain'
import type { ReportMetrics } from './reportModel'
import { formatBRL } from '../../lib/utils/formatters'

export const EXPORT_FORMATS = {
  landscape: { label: 'Paisagem 16:9', width: 1920, height: 1080 },
  square: { label: 'Quadrado 1:1', width: 1080, height: 1080 },
  portrait: { label: 'Retrato 4:5', width: 1080, height: 1350 },
  a4: { label: 'A4 vertical', width: 2480, height: 3508 },
} as const
export type ExportFormat = keyof typeof EXPORT_FORMATS

export function ReportExportCanvas({ metrics, filters, format, year }: { metrics: ReportMetrics; filters: ReportFilterRequest; format: ExportFormat; year: number }) {
  const size = EXPORT_FORMATS[format]
  const compact = format === 'square' || format === 'portrait'
  const period = `${filters.dateFrom ?? 'Início'} a ${filters.dateTo ?? 'Atual'}`
  const max = Math.max(1, ...metrics.monthly.map((row) => row.forecast), ...metrics.monthly.map((row) => row.actual))
  return <div className={`report-export-canvas report-export-${format}`} style={{ width: size.width, height: size.height }}>
    <header><div><span className="report-export-brand">COST REDUCTION / REPORT STUDIO</span><h1>Panorama de resultados</h1><p>Exercício {year} · {period}</p></div><div className="report-export-mark">CR<span>+</span></div></header>
    <div className="report-export-kpis">
      <article><span>IDEIAS</span><strong>{metrics.totalIdeas}</strong><small>{metrics.withoutSaving} sem saving informado</small></article>
      <article><span>SAVING ESPERADO</span><strong>{formatBRL(metrics.expected)}</strong><small>Potencial das ideias</small></article>
      <article><span>APROVADO</span><strong>{formatBRL(metrics.approved)}</strong><small>Valor registrado nas ideias</small></article>
      <article><span>FORECAST</span><strong>{formatBRL(metrics.forecast)}</strong><small>Previsão das ideias</small></article>
      <article><span>REALIZADO</span><strong>{formatBRL(metrics.actual)}</strong><small>Resultado das ideias</small></article>
    </div>
    <div className="report-export-body">
      <section className="report-export-panel report-export-monthly">
        <h2>Planejado × realizado</h2><p>Valores mensais reconhecidos · exercício {year}</p>
        {metrics.monthlyAvailable ? <><div className="report-export-legend"><span>● Forecast mensal</span><span>● Actual mensal</span></div><div className="report-export-months">{metrics.monthly.map((row) => <div key={row.monthNumber} className="report-export-month"><div className="report-export-columns"><i style={{ height: `${Math.max(2, row.forecast / max * 100)}%` }} title={formatBRL(row.forecast)}/><b style={{ height: `${Math.max(2, row.actual / max * 100)}%` }} title={formatBRL(row.actual)}/></div><small>{row.month.slice(0, 3)}</small></div>)}</div><div className="report-export-monthly-totals"><span>Meta {formatBRL(metrics.monthlyTarget)}</span><span>Previsto {formatBRL(metrics.monthlyForecast)}</span><span>Realizado {formatBRL(metrics.monthlyActual)}</span></div></> : <div className="report-export-no-data">Série mensal indisponível para este exercício.</div>}
      </section>
      <section className="report-export-panel"><h2>Squads em destaque</h2><p>Forecast das ideias por squad de origem</p><div className="report-export-list">{metrics.bySquad.slice(0, compact ? 4 : 6).map((row, index) => <div key={row.key}><em>{String(index + 1).padStart(2, '0')}</em><span>{row.label}<small>{row.count} ideias</small></span><strong>{formatBRL(row.value)}</strong></div>)}</div></section>
      <section className="report-export-panel"><h2>Categorias</h2><p>Participação no forecast das ideias</p><div className="report-export-list">{metrics.byCategory.slice(0, compact ? 4 : 6).map((row) => <div key={row.key}><span>{row.label}<small>{row.count} ideias · {row.share.toFixed(0)}% dos registros</small></span><strong>{formatBRL(row.value)}</strong></div>)}</div></section>
      {!compact && <section className="report-export-panel"><h2>Principais ideias</h2><p>Ordenadas pelo resultado realizado</p><div className="report-export-list">{metrics.topIdeas.map((idea) => <div key={idea.id}><span>{idea.title}<small>{idea.status}</small></span><strong>{formatBRL(idea.actualSaving)}</strong></div>)}</div></section>}
    </div>
    <footer><span>Emitido em {new Date().toLocaleDateString('pt-BR')} · Base: {filters.dateBasis === 'approved' ? 'aprovação' : filters.dateBasis === 'implemented' ? 'implementação' : filters.dateBasis === 'origin' ? 'origem' : 'criação'}</span><span>Valores por ideia e série mensal possuem bases temporais distintas.</span></footer>
  </div>
}
