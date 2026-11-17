import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, ExternalLink } from 'lucide-react'
import { toPng } from 'html-to-image'
import toast from 'react-hot-toast'
import type { ReportFilterRequest } from '../../types/domain'
import { formatBRL } from '../../lib/utils/formatters'
import type { ReportMetrics } from './reportModel'
import { EXPORT_FORMATS, ReportExportCanvas, type ExportFormat } from './ReportExportCanvas'

type Experience = 'executive' | 'analytical' | 'visual'
export function ReportStudio({ metrics, comparison, filters, year }: { metrics: ReportMetrics; comparison: ReportMetrics | null; filters: ReportFilterRequest; year: number }) {
  const [experience, setExperience] = useState<Experience>('executive')
  const [format, setFormat] = useState<ExportFormat>('landscape')
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState<'actual' | 'forecast' | 'title'>('actual')
  const [busy, setBusy] = useState(false)
  const canvas = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => metrics.ideas.filter((idea) => `${idea.title} ${idea.owner} ${idea.mbiId ?? ''}`.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR'))).sort((a, b) => order === 'title' ? a.title.localeCompare(b.title) : (b[order === 'actual' ? 'actualSaving' : 'forecastSaving'] ?? 0) - (a[order === 'actual' ? 'actualSaving' : 'forecastSaving'] ?? 0)), [metrics.ideas, order, query])
  const size = EXPORT_FORMATS[format]
  const previewScale = Math.min(0.45, (typeof window === 'undefined' ? 920 : window.innerWidth - 96) / size.width)
  const savePng = async () => {
    if (!canvas.current) return
    setBusy(true)
    try {
      await document.fonts.ready
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      const dataUrl = await toPng(canvas.current, { width: size.width, height: size.height, pixelRatio: 1, cacheBust: true, style: { transform: 'none' } })
      const link = document.createElement('a')
      const period = `${filters.dateFrom ?? 'inicio'}-${filters.dateTo ?? 'atual'}`
      link.download = `report-studio-visual-${period}-${format}.png`
      link.href = dataUrl
      link.click()
      toast.success('Imagem PNG gerada.')
    } catch (error) { toast.error(error instanceof Error ? `Não foi possível gerar o PNG: ${error.message}` : 'Não foi possível gerar o PNG. Tente novamente.') }
    finally { setBusy(false) }
  }
  return <section className="report-studio">
    <div className="report-studio-tabs" role="tablist" aria-label="Experiência de relatório">
      {([['executive', 'Executive Report'], ['analytical', 'Analytical Report'], ['visual', 'Visual Report']] as const).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={experience === key} className={experience === key ? 'active' : ''} onClick={() => setExperience(key)}>{label}</button>)}
    </div>
    {experience === 'executive' && <div className="report-studio-content">
      <div className="report-studio-title"><div><span>EXECUTIVE REPORT</span><h2>Panorama de resultados</h2><p>{filters.dateFrom ?? 'Início'} a {filters.dateTo ?? 'Atual'} · {metrics.totalIdeas} ideias</p></div><strong>{metrics.achievement === null ? 'Meta indisponível' : `${metrics.achievement.toFixed(1)}% da meta mensal`}</strong></div>
      <div className="report-studio-stats">{([['Esperado', metrics.expected], ['Aprovado', metrics.approved], ['Forecast', metrics.forecast], ['Realizado', metrics.actual]] as const).map(([label, value]) => <article key={label}><span>{label} · ideias</span><strong>{formatBRL(value)}</strong></article>)}</div>
      <div className="report-studio-grid"><article><h3>Planejado × realizado por mês</h3><small>Exercício {year} · BRL por mês</small>{metrics.monthlyAvailable ? <div className="report-studio-months">{metrics.monthly.map((row) => <div key={row.monthNumber}><span>{row.month.slice(0, 3)}</span><i style={{ width: `${Math.min(100, row.forecast / Math.max(1, metrics.monthlyForecast) * 500)}%` }}/><b style={{ width: `${Math.min(100, row.actual / Math.max(1, metrics.monthlyForecast) * 500)}%` }}/><strong>{formatBRL(row.actual)}</strong></div>)}</div> : <p>Série mensal indisponível para este exercício.</p>}<p className="report-studio-note">Forecast e realizado mensais: {formatBRL(metrics.monthlyForecast)} × {formatBRL(metrics.monthlyActual)}</p></article>
      <article><h3>Ranking de squads</h3><small>Forecast das ideias · squad de origem</small><div className="report-studio-ranking">{metrics.bySquad.slice(0, 6).map((row, index) => <div key={row.key}><em>{index + 1}</em><span>{row.label}<small>{row.count} ideias</small></span><strong>{formatBRL(row.value)}</strong></div>)}</div></article>
      <article><h3>Saving por categoria</h3><small>Forecast das ideias</small><div className="report-studio-ranking">{metrics.byCategory.slice(0, 6).map((row) => <div key={row.key}><span>{row.label}<small>{row.count} ideias</small></span><strong>{formatBRL(row.value)}</strong></div>)}</div></article>
      <article><h3>Principais ideias</h3><small>Resultado realizado</small><div className="report-studio-ranking">{metrics.topIdeas.map((idea) => <div key={idea.id}><Link to={`/ideas/${idea.id}`}>{idea.title}</Link><strong>{formatBRL(idea.actualSaving)}</strong></div>)}</div></article></div>
      <div className="report-studio-alerts"><span>{metrics.withoutSaving} ideias com saving desconhecido</span><span>{metrics.belowExpected} ideias aprovadas abaixo do esperado</span><span>{metrics.byStatus.map((row) => `${row.label}: ${row.count} (${row.share.toFixed(0)}%)`).join(' · ')}</span></div>
      {comparison && <div className="report-studio-comparison"><h3>Comparação entre exercícios</h3><p>Mesmo recorte e data de referência; valores globais das ideias, sem misturar séries mensais.</p><div><span>Exercício anterior: <strong>{comparison.totalIdeas} ideias</strong> · {formatBRL(comparison.actual)} realizado</span><span>Exercício selecionado: <strong>{metrics.totalIdeas} ideias</strong> · {formatBRL(metrics.actual)} realizado</span></div></div>}
    </div>}
    {experience === 'analytical' && <div className="report-studio-content"><div className="report-studio-title"><div><span>ANALYTICAL REPORT</span><h2>Explore as ideias</h2><p>Busca, ordenação e detalhe preservam o recorte aplicado acima.</p></div></div><div className="report-studio-tools"><input aria-label="Buscar ideias" placeholder="Buscar ideia, responsável ou MBI" value={query} onChange={(event) => setQuery(event.target.value)}/><select aria-label="Ordenar ideias" value={order} onChange={(event) => setOrder(event.target.value as typeof order)}><option value="actual">Maior realizado</option><option value="forecast">Maior forecast</option><option value="title">Título A–Z</option></select></div><div className="report-studio-grid"><article><h3>Status</h3>{metrics.byStatus.map((row) => <p key={row.key}>{row.label}: <strong>{row.count}</strong> · {row.share.toFixed(1)}% · {formatBRL(row.value)}</p>)}</article><article><h3>Responsáveis</h3>{metrics.byOwner.slice(0, 8).map((row) => <p key={row.key}>{row.label}: <strong>{row.count}</strong> · {formatBRL(row.value)}</p>)}</article></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Ideia</th><th>Responsável</th><th>Squad</th><th>Status</th><th>Esperado</th><th>Forecast</th><th>Realizado</th><th>Detalhe</th></tr></thead><tbody>{rows.map((idea) => <tr key={idea.id}><td>{idea.title}</td><td>{idea.owner}</td><td>{idea.origin?.squadId ?? idea.squadId}</td><td>{idea.status}</td><td>{idea.expectedSavingKnown === false ? 'Desconhecido' : formatBRL(idea.expectedSaving)}</td><td>{formatBRL(idea.forecastSaving)}</td><td>{formatBRL(idea.actualSaving)}</td><td><Link to={`/ideas/${idea.id}`} aria-label={`Abrir ${idea.title}`}><ExternalLink size={16}/></Link></td></tr>)}</tbody></table></div><p>{rows.length} ideias encontradas</p></div>}
    {experience === 'visual' && <div className="report-studio-content"><div className="report-studio-title"><div><span>VISUAL REPORT / EXPORT STUDIO</span><h2>Imagem pronta para compartilhar</h2><p>Prévia do conteúdo exportado, sem controles de navegação.</p></div></div><div className="report-studio-tools"><label>Formato <select value={format} onChange={(event) => setFormat(event.target.value as ExportFormat)}>{Object.entries(EXPORT_FORMATS).map(([key, value]) => <option key={key} value={key}>{value.label} · {value.width} × {value.height}</option>)}</select></label><button type="button" onClick={() => void savePng()} disabled={busy}><Download size={16}/>{busy ? 'Gerando PNG…' : 'Baixar PNG'}</button></div><div className="report-export-preview" style={{ height: size.height * previewScale }}><div ref={canvas} style={{ transform: `scale(${previewScale})`, transformOrigin: 'top left' }}><ReportExportCanvas metrics={metrics} filters={filters} format={format} year={year}/></div></div></div>}
  </section>
}
