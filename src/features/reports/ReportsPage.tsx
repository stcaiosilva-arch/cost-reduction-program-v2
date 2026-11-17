import { useMemo, useState } from 'react'
import { BarChart3, Download, FileSpreadsheet, FileText, RefreshCw, UserRound, UsersRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { useAuth } from '../../app/providers/AuthProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/forms/Fields'
import { Badge } from '../../components/ui/Badge'
import { IDEA_STATUSES } from '../../lib/ideaStatus'
import { formatBRL, formatDate } from '../../lib/utils/formatters'
import type { GeneratedReport, ReportFilterRequest, ReportStatus, ReportType } from '../../types/domain'
import { buildReportMetrics, memberOwnFilters, reportPeriod } from './reportModel'
import { generateReportWorkbook } from './excelReport'
import { ReportStudio } from './ReportStudio'
import './reportStudio.css'

type ViewMode = 'management' | 'squad' | 'person'
const reportLabels: Record<ReportType, string> = { 'executive-summary': 'Resumo executivo', ideas: 'Portfólio de ideias', 'saving-mce': 'Saving e MCE', actions: 'Central de ações' }
const statusLabels: Record<ReportStatus, string> = { generating: 'Gerando', completed: 'Concluído', failed: 'Falhou' }

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a')
  anchor.href = url; anchor.download = fileName; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ReportsPage() {
  const { data, loading, reload, generateReport, downloadReport } = useAppData()
  const { profile } = useAuth()
  const managerial = profile?.role === 'ADMIN' || profile?.role === 'MANAGER'
  const year = data?.year ?? new Date().getFullYear()
  const initialPeriod = reportPeriod(year, 'year')
  const [view, setView] = useState<ViewMode>(managerial ? 'management' : 'person')
  const [period, setPeriod] = useState<'year' | 'first-half' | 'second-half' | 'custom'>('year')
  const [reportYear, setReportYear] = useState(year)
  const [filters, setFilters] = useState<ReportFilterRequest>({ type: 'ideas', template: managerial ? 'management' : 'person', reportTitle: managerial ? 'Panorama gerencial' : 'Meus resultados', ...initialPeriod })
  const [busy, setBusy] = useState<'pdf' | 'excel' | string | null>(null)
  const [historyType, setHistoryType] = useState<'all' | ReportType>('all')
  const effectiveFilters = useMemo(() => {
    if (!data || !profile || managerial) return filters
    const scoped = { ...filters, squadId: profile.squadId, template: view === 'person' ? 'person' as const : 'squad' as const, reportTitle: view === 'person' ? 'Meus resultados' : 'Resultado do meu squad' }
    return view === 'person' ? memberOwnFilters(profile.id, profile.name, data, scoped) : { ...scoped, ownerProfileId: undefined, ownerName: undefined }
  }, [data, filters, managerial, profile, view])
  const metrics = useMemo(() => data ? buildReportMetrics(data, effectiveFilters) : null, [data, effectiveFilters])
  const previousMetrics = useMemo(() => data && effectiveFilters.dateFrom && effectiveFilters.dateTo && effectiveFilters.dateFrom.slice(0, 4) === effectiveFilters.dateTo.slice(0, 4)
    ? buildReportMetrics(data, { ...effectiveFilters, dateFrom: effectiveFilters.dateFrom!.replace(/^\d{4}/, String(Number(effectiveFilters.dateFrom!.slice(0, 4)) - 1)), dateTo: effectiveFilters.dateTo!.replace(/^\d{4}/, String(Number(effectiveFilters.dateTo!.slice(0, 4)) - 1)) })
    : null, [data, effectiveFilters])
  const history = useMemo(() => data?.generatedReports.filter((report) => historyType === 'all' || report.type === historyType) ?? [], [data, historyType])
  if (loading) return <LoadingState/>
  if (!data || !profile || !metrics) return <ErrorState message="Dados de relatórios indisponíveis." retry={() => void reload()}/>

  const owners = Array.from(new Set(data.ideas.map((idea) => idea.owner).filter(Boolean))).sort()
  const categories = Array.from(new Set(data.ideas.map((idea) => idea.category).filter(Boolean))).sort()
  const setFilter = <K extends keyof ReportFilterRequest>(key: K, value: ReportFilterRequest[K]) => setFilters((current) => ({ ...current, [key]: value || undefined }))
  const changePeriod = (next: typeof period) => { setPeriod(next); if (next !== 'custom') setFilters((current) => ({ ...current, ...reportPeriod(reportYear, next) })) }
  const selectView = (next: ViewMode) => {
    setView(next)
    setFilters((current) => ({ ...current, template: next, reportTitle: next === 'management' ? 'Panorama gerencial' : next === 'squad' ? 'Resultado do squad' : 'Resultado por pessoa', squadId: managerial ? current.squadId : profile.squadId, ownerName: next === 'person' && managerial ? current.ownerName : undefined, ownerProfileId: undefined }))
  }
  const exportPdf = async () => { setBusy('pdf'); try { const report = await generateReport(effectiveFilters); downloadBlob(await downloadReport(report), report.fileName ?? 'relatorio.pdf') } catch (reason) { toast.error(reason instanceof Error ? reason.message : 'Falha ao gerar PDF.') } finally { setBusy(null) } }
  const exportExcel = async () => { setBusy('excel'); try { downloadBlob(await generateReportWorkbook(data, effectiveFilters), `cost-reduction-${effectiveFilters.template ?? 'relatorio'}-${new Date().toISOString().slice(0, 10)}.xlsx`); toast.success('Planilha gerada com os dados da prévia.') } catch (reason) { toast.error(reason instanceof Error ? reason.message : 'Falha ao gerar Excel.') } finally { setBusy(null) } }
  const handleDownload = async (report: GeneratedReport) => { setBusy(report.id); try { downloadBlob(await downloadReport(report), report.fileName ?? `${report.name}.pdf`) } catch (reason) { toast.error(reason instanceof Error ? reason.message : 'Arquivo indisponível.') } finally { setBusy(null) } }
  const maxStatus = Math.max(...metrics.byStatus.map((item) => item.count), 1)

  return <div className="reports-workspace">
    <PageHeader eyebrow={managerial ? 'Visão gerencial' : 'Área do team member'} title="Central de Relatórios" description={managerial ? 'Compare resultados, configure o recorte e exporte informações gerenciais.' : 'Acompanhe seus resultados e o consolidado confidencial do seu squad.'} actions={<Button variant="secondary" onClick={() => void reload()}><RefreshCw size={15}/>Atualizar</Button>}/>
    <section className="report-view-selector" aria-label="Modelo do relatório">
      {managerial && <button className={view === 'management' ? 'active' : ''} onClick={() => selectView('management')}><BarChart3/><span><strong>Panorama gerencial</strong><small>Comparativo entre squads</small></span></button>}
      <button className={view === 'squad' ? 'active' : ''} onClick={() => selectView('squad')}><UsersRound/><span><strong>{managerial ? 'Por squad' : 'Meu squad'}</strong><small>Consolidado do time</small></span></button>
      <button className={view === 'person' ? 'active' : ''} onClick={() => selectView('person')}><UserRound/><span><strong>{managerial ? 'Por pessoa' : 'Meus resultados'}</strong><small>Contribuição individual</small></span></button>
    </section>
    <Card className="report-filter-panel">
      <div className="report-filter-heading"><div><strong>Configure o relatório</strong><span>{metrics.totalIdeas} registros na prévia</span></div><Button size="sm" variant="ghost" onClick={() => { setPeriod('year'); setFilters({ type: 'ideas', template: view, reportTitle: filters.reportTitle, ...initialPeriod }) }}>Limpar filtros</Button></div>
      <div className="report-filter-grid">
        <Field label="Exercício"><Input type="number" min="2000" max="2100" value={reportYear} onChange={(event) => { const next = Number(event.target.value); setReportYear(next); if (next >= 2000 && next <= 2100 && period !== 'custom') setFilters((current) => ({ ...current, ...reportPeriod(next, period) })) }}/></Field>
        <Field label="Período"><Select value={period} onChange={(event) => changePeriod(event.target.value as typeof period)}><option value="year">Ano completo</option><option value="first-half">1º semestre</option><option value="second-half">2º semestre</option><option value="custom">Personalizado</option></Select></Field>
        <Field label="Data de referência"><Select value={filters.dateBasis ?? 'created'} onChange={(event) => setFilter('dateBasis', event.target.value as ReportFilterRequest['dateBasis'])}><option value="created">Criação</option><option value="approved">Aprovação</option><option value="implemented">Implementação</option><option value="origin">Exercício de origem</option></Select></Field>
        {period === 'custom' && <><Field label="Data inicial"><Input type="date" value={filters.dateFrom ?? ''} onChange={(event) => setFilter('dateFrom', event.target.value)}/></Field><Field label="Data final"><Input type="date" value={filters.dateTo ?? ''} onChange={(event) => setFilter('dateTo', event.target.value)}/></Field></>}
        {managerial && view !== 'person' && <Field label="Squad"><Select value={filters.squadId ?? ''} onChange={(event) => setFilter('squadId', event.target.value)}><option value="">Todos os squads</option>{data.squads.map((squad) => <option key={squad.id} value={squad.id}>{squad.name}</option>)}</Select></Field>}
        {managerial && view === 'person' && <Field label="Pessoa"><Select value={filters.ownerProfileId ?? filters.ownerName ?? ''} onChange={(event) => { const value = event.target.value; setFilters((current) => ({ ...current, ownerProfileId: value && data.profiles.some((person) => person.id === value) ? value : undefined, ownerName: value && !data.profiles.some((person) => person.id === value) ? value : undefined })) }}><option value="">Todas as pessoas</option>{data.profiles.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}{owners.filter((owner) => !data.profiles.some((person) => person.name === owner)).map((owner) => <option key={owner} value={owner}>{owner} (legado)</option>)}</Select></Field>}
        <Field label="Tipo de ideia"><Select value={filters.ideaType ?? ''} onChange={(event) => setFilter('ideaType', event.target.value as ReportFilterRequest['ideaType'])}><option value="">Todos</option><option>Package</option><option>Parts</option><option>Process</option></Select></Field>
        <Field label="Categoria"><Select value={filters.category ?? ''} onChange={(event) => setFilter('category', event.target.value)}><option value="">Todas</option>{categories.map((category) => <option key={category}>{category}</option>)}</Select></Field>
        <Field label="Status"><Select value={filters.ideaStatus ?? ''} onChange={(event) => setFilter('ideaStatus', event.target.value as ReportFilterRequest['ideaStatus'])}><option value="">Todos</option>{IDEA_STATUSES.map((status) => <option key={status}>{status}</option>)}</Select></Field>
      </div>
      {!managerial && <div className="report-confidentiality"><strong>Escopo protegido:</strong> esta área contém apenas seus resultados e os dados do seu squad. Comparações com outros squads não estão disponíveis.</div>}
    </Card>
    <ReportStudio metrics={metrics} comparison={previousMetrics} filters={effectiveFilters} year={year}/>
    <section className="report-kpis">
      <Card><span>Total de ideias</span><strong>{metrics.totalIdeas}</strong><small>{metrics.withoutSaving} sem saving informado</small></Card><Card><span>Saving esperado</span><strong>{formatBRL(metrics.expected)}</strong><small>Potencial informado</small></Card><Card><span>Aprovado</span><strong>{formatBRL(metrics.approved)}</strong><small>Ideias validadas</small></Card><Card><span>Forecast</span><strong>{formatBRL(metrics.forecast)}</strong><small>Cenário planejado</small></Card><Card><span>Realizado</span><strong>{formatBRL(metrics.actual)}</strong><small>Resultado registrado</small></Card>
    </section>
    <section className="report-preview-grid">
      <Card className="report-chart-card"><div className="report-section-title"><div><strong>Distribuição por status</strong><span>Funil das ideias selecionadas</span></div></div>{metrics.byStatus.length ? <div className="report-bars">{metrics.byStatus.map((item) => <div key={item.label}><label><span>{item.label}</span><b>{item.count}</b></label><i><em style={{ width: `${item.count / maxStatus * 100}%` }}/></i></div>)}</div> : <div className="report-empty">Nenhuma ideia no período.</div>}</Card>
      <Card className="report-ranking-card"><div className="report-section-title"><div><strong>{view === 'person' && !managerial ? 'Meus tipos de ideia' : 'Destaques por responsável'}</strong><span>Ordenado pelo potencial financeiro</span></div></div><ol>{(view === 'person' && !managerial ? metrics.byType : metrics.byOwner).slice(0, 5).map((item) => <li key={item.label}><span><b>{item.label}</b><small>{item.count} {item.count === 1 ? 'ideia' : 'ideias'}</small></span><strong>{formatBRL(item.value)}</strong></li>)}</ol></Card>
    </section>
    <Card className="report-detail-card"><div className="report-section-title"><div><strong>Detalhamento da prévia</strong><span>Os arquivos exportados usarão exatamente este recorte.</span></div><div className="report-export-actions"><Button variant="secondary" disabled={Boolean(busy)} onClick={() => void exportExcel()}><FileSpreadsheet size={15}/>{busy === 'excel' ? 'Gerando…' : 'Excel'}</Button><Button disabled={Boolean(busy)} onClick={() => void exportPdf()}><FileText size={15}/>{busy === 'pdf' ? 'Gerando…' : 'Gerar PDF'}</Button></div></div><div className="table-wrap" role="region" aria-label="Prévia das ideias" tabIndex={0}><table className="data-table report-preview-table"><thead><tr><th>MBI / Ideia</th><th>Responsável</th><th>Tipo</th><th>Status</th><th>Forecast</th><th>Implementação</th></tr></thead><tbody>{metrics.ideas.slice(0, 50).map((idea) => <tr key={idea.id}><td><div className="table-primary">{idea.title}</div><div className="table-secondary">{idea.mbiId ?? 'MBI pendente'}</div></td><td>{idea.owner}</td><td>{idea.type}</td><td><Badge tone={idea.status.includes('Implementadas') || idea.status.includes('Aprovadas') ? 'green' : 'blue'}>{idea.status}</Badge></td><td>{formatBRL(idea.forecastSaving)}</td><td>{idea.plannedImplementation ? formatDate(idea.plannedImplementation) : 'Não informada'}</td></tr>)}</tbody></table>{metrics.ideas.length > 50 && <div className="report-table-note">Prévia limitada a 50 linhas. A exportação contém os {metrics.ideas.length} registros.</div>}</div></Card>
    <Card className="report-history"><div className="report-history-header"><div><h2>Relatórios gerados</h2><p>PDFs arquivados com autoria e filtros da geração.</p></div><Select aria-label="Tipo de relatório" value={historyType} onChange={(event) => setHistoryType(event.target.value as 'all' | ReportType)}><option value="all">Todos os tipos</option>{Object.entries(reportLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}</Select></div><div className="table-wrap"><table className="data-table report-table"><thead><tr><th>Relatório</th><th>Status</th><th>Gerado por</th><th>Data</th><th>Ação</th></tr></thead><tbody>{history.map((report) => <tr key={report.id}><td><div className="table-primary">{report.name}</div><div className="table-secondary">{report.fileName ?? report.error ?? report.id}</div></td><td><Badge tone={report.status === 'completed' ? 'green' : report.status === 'failed' ? 'red' : 'amber'} dot>{statusLabels[report.status]}</Badge></td><td>{report.generatedByName}</td><td>{formatDate(report.createdAt.slice(0, 10))}</td><td><Button size="sm" variant="ghost" disabled={report.status !== 'completed' || busy === report.id} onClick={() => void handleDownload(report)}><Download size={14}/>Download</Button></td></tr>)}</tbody></table>{history.length === 0 && <div className="report-empty">Nenhum relatório gerado neste escopo.</div>}</div></Card>
  </div>
}
