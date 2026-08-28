import { useMemo, useState } from 'react'
import { BarChart3, ClipboardList, Download, FileText, ListTodo, Presentation, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Field, Input, Select } from '../../components/forms/Fields'
import { Badge } from '../../components/ui/Badge'
import { usePermissions } from '../../hooks/usePermissions'
import { formatDate } from '../../lib/utils/formatters'
import type { GeneratedReport, ReportFilterRequest, ReportStatus, ReportType } from '../../types/domain'

const reportCards = [
  { type: 'executive-summary' as const, title: 'Executive Summary', description: 'KPIs do período e ranking consolidado dos Squads.', icon: Presentation },
  { type: 'ideas' as const, title: 'Relatório de Ideias', description: 'Portfólio filtrado, responsáveis, etapas, prazos e savings.', icon: ClipboardList },
  { type: 'saving-mce' as const, title: 'Saving e MCE', description: 'Target, Expected, Forecast, Actual e variação mensal.', icon: BarChart3 },
  { type: 'actions' as const, title: 'Central de Ações', description: 'Ações abertas, vencidas, bloqueadas e concluídas.', icon: ListTodo },
]
const reportLabels = Object.fromEntries(reportCards.map((item) => [item.type, item.title])) as Record<ReportType, string>
const statusLabels: Record<ReportStatus, string> = { generating: 'Gerando', completed: 'Concluído', failed: 'Falhou' }

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = fileName; anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ReportsPage() {
  const { data, loading, reload, generateReport, downloadReport } = useAppData()
  const { can } = usePermissions()
  const allowed = can('canExportReports')
  const [selectedType, setSelectedType] = useState<ReportType | null>(null)
  const [filters, setFilters] = useState<ReportFilterRequest>({ type: 'executive-summary', dateFrom: '2026-01-01', dateTo: '2026-12-31' })
  const [generating, setGenerating] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [historyType, setHistoryType] = useState<'all' | ReportType>('all')
  const [historyStatus, setHistoryStatus] = useState<'all' | ReportStatus>('all')
  const [historyDate, setHistoryDate] = useState('')
  const history = useMemo(() => data?.generatedReports.filter((report) => (historyType === 'all' || report.type === historyType) && (historyStatus === 'all' || report.status === historyStatus) && (!historyDate || report.createdAt.slice(0, 10) === historyDate)) ?? [], [data, historyType, historyStatus, historyDate])
  if (loading) return <LoadingState/>
  if (!data) return <ErrorState message="Dados de relatórios indisponíveis." retry={() => void reload()}/>

  const openGenerator = (type: ReportType) => {
    setSelectedType(type)
    setFilters({ type, dateFrom: '2026-01-01', dateTo: '2026-12-31' })
  }
  const setFilter = <K extends keyof ReportFilterRequest>(key: K, value: ReportFilterRequest[K]) => setFilters((current) => ({ ...current, [key]: value || undefined }))
  const runGeneration = async () => {
    if (!allowed) { toast.error('Seu perfil não possui permissão para exportar relatórios.'); return }
    if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) { toast.error('A data inicial deve ser anterior à data final.'); return }
    setGenerating(true)
    try {
      const report = await generateReport(filters)
      const blob = await downloadReport(report)
      downloadBlob(blob, report.fileName ?? 'relatorio.pdf')
      setSelectedType(null)
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : 'Falha ao gerar relatório.') }
    finally { setGenerating(false) }
  }
  const handleDownload = async (report: GeneratedReport) => {
    if (!allowed || report.status !== 'completed') return
    setDownloadingId(report.id)
    try { downloadBlob(await downloadReport(report), report.fileName ?? `${report.name}.pdf`) }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : 'Arquivo indisponível.') }
    finally { setDownloadingId(null) }
  }

  return <>
    <PageHeader eyebrow="Análise e comunicação" title="Relatórios" description="Gere documentos rastreáveis e recupere exatamente os arquivos arquivados." actions={<Button variant="secondary" onClick={() => void reload()}><RefreshCw size={15}/>Atualizar histórico</Button>}/>
    {!allowed && <div className="report-permission-note">Seu perfil pode consultar esta área, mas não possui permissão para gerar ou baixar relatórios.</div>}
    <section className="report-catalog"><h2>Selecione um relatório para gerar</h2><div className="report-grid">{reportCards.map(({ type, title, description, icon: Icon }) => <Card className="report-card" key={type}><div className="report-icon"><Icon size={20}/></div><h3>{title}</h3><p>{description}</p><Button variant="secondary" disabled={!allowed} onClick={() => openGenerator(type)}>Configurar relatório <FileText size={14}/></Button></Card>)}</div></section>
    <section className="report-history"><div className="report-history-header"><div><h2>Relatórios gerados</h2><p>Arquivos imutáveis, filtros e autoria da geração.</p></div><div className="report-history-filters"><Input aria-label="Data de geração" type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)}/><Select aria-label="Tipo de relatório" value={historyType} onChange={(event) => setHistoryType(event.target.value as 'all' | ReportType)}><option value="all">Todos os tipos</option>{reportCards.map((item) => <option key={item.type} value={item.type}>{item.title}</option>)}</Select><Select aria-label="Status do relatório" value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value as 'all' | ReportStatus)}><option value="all">Todos os status</option><option value="completed">Concluído</option><option value="generating">Gerando</option><option value="failed">Falhou</option></Select></div></div>
      <div className="table-wrap" role="region" aria-label="Histórico de relatórios" tabIndex={0}><table className="data-table report-table"><thead><tr><th>Relatório</th><th>Tipo</th><th>Status</th><th>Gerado por</th><th>Data</th><th>Ação</th></tr></thead><tbody>{history.map((report) => <tr key={report.id}><td><div className="table-primary">{report.name}</div><div className="table-secondary">{report.fileName ?? report.error ?? report.id}</div></td><td>{reportLabels[report.type]}</td><td><Badge tone={report.status === 'completed' ? 'green' : report.status === 'failed' ? 'red' : 'amber'} dot>{statusLabels[report.status]}</Badge></td><td>{report.generatedByName}</td><td className="nowrap">{formatDate(report.createdAt.slice(0, 10))}</td><td><Button size="sm" variant="ghost" disabled={!allowed || report.status !== 'completed' || downloadingId === report.id} onClick={() => void handleDownload(report)}><Download size={14}/>{downloadingId === report.id ? 'Baixando…' : 'Download'}</Button></td></tr>)}</tbody></table>{history.length === 0 && <div className="report-history-empty">Nenhum relatório corresponde aos filtros.</div>}</div>
    </section>
    <Modal open={selectedType !== null} title={selectedType ? reportLabels[selectedType] : 'Gerar relatório'} onClose={() => !generating && setSelectedType(null)}>
      <div className="report-filter-form"><p>O PDF será arquivado com os dados e filtros usados nesta geração.</p><div className="form-grid"><Field label={selectedType === 'actions' ? 'Vencimento inicial' : selectedType === 'saving-mce' ? 'Mês inicial' : 'Data inicial'}><Input type="date" value={filters.dateFrom ?? ''} onChange={(event) => setFilter('dateFrom', event.target.value)}/></Field><Field label={selectedType === 'actions' ? 'Vencimento final' : selectedType === 'saving-mce' ? 'Mês final' : 'Data final'}><Input type="date" value={filters.dateTo ?? ''} onChange={(event) => setFilter('dateTo', event.target.value)}/></Field>
        {selectedType === 'ideas' && <><Field label="Squad"><Select value={filters.squadId ?? ''} onChange={(event) => setFilter('squadId', event.target.value)}><option value="">Todos</option>{data.squads.map((squad) => <option value={squad.id} key={squad.id}>{squad.name}</option>)}</Select></Field><Field label="Tipo"><Select value={filters.ideaType ?? ''} onChange={(event) => setFilter('ideaType', event.target.value as ReportFilterRequest['ideaType'])}><option value="">Todos</option><option>Package</option><option>Parts</option><option>Process</option></Select></Field><Field label="Status"><Select value={filters.ideaStatus ?? ''} onChange={(event) => setFilter('ideaStatus', event.target.value as ReportFilterRequest['ideaStatus'])}><option value="">Todos</option>{['Draft','Submitted','Under Analysis','Validation','LI4 Approved','LI5 Implemented','LI6 Rejected'].map((status) => <option key={status}>{status}</option>)}</Select></Field></>}
        {selectedType === 'actions' && <><Field label="Squad"><Select value={filters.squadId ?? ''} onChange={(event) => setFilter('squadId', event.target.value)}><option value="">Todos</option>{data.squads.map((squad) => <option value={squad.id} key={squad.id}>{squad.name}</option>)}</Select></Field><Field label="Prioridade"><Select value={filters.priority ?? ''} onChange={(event) => setFilter('priority', event.target.value as ReportFilterRequest['priority'])}><option value="">Todas</option><option>Baixa</option><option>Média</option><option>Alta</option><option>Crítica</option></Select></Field><Field label="Status"><Select value={filters.actionStatus ?? ''} onChange={(event) => setFilter('actionStatus', event.target.value as ReportFilterRequest['actionStatus'])}><option value="">Todos</option>{['Open','In Progress','Blocked','Completed','Cancelled'].map((status) => <option key={status}>{status}</option>)}</Select></Field></>}
      </div><div className="modal-actions"><Button variant="secondary" disabled={generating} onClick={() => setSelectedType(null)}>Cancelar</Button><Button disabled={generating || !allowed} onClick={() => void runGeneration()}>{generating ? 'Gerando e arquivando…' : 'Gerar PDF'}</Button></div></div>
    </Modal>
  </>
}
