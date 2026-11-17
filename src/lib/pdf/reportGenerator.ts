import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { AppSnapshot, ReportFilterRequest, ReportType } from '../../types/domain'
import { formatBRL, formatDate } from '../utils/formatters'
import { appendAnnualCredits } from './annualCredits'
import { buildReportMetrics, filterReportIdeas, reportMonthlyRows } from '../../features/reports/reportModel'

export interface GeneratedPdf { blob: Blob; fileName: string; name: string }

export const reportLabels: Record<ReportType, string> = {
  'executive-summary': 'Executive Summary',
  ideas: 'Relatório de Ideias',
  'saving-mce': 'Saving e MCE',
  actions: 'Central de Ações',
}

export function reportYear(data: AppSnapshot, now = new Date()): number {
  return data.year ?? now.getFullYear()
}

export function monthlyRowsForPeriod(data: AppSnapshot, filters: Pick<ReportFilterRequest, 'dateFrom' | 'dateTo'>) {
  return reportMonthlyRows(data, { type: 'saving-mce', ...filters })
}

function createDocument(title: string, filters: ReportFilterRequest) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  doc.setFillColor(0, 44, 95)
  doc.rect(0, 0, 297, 32, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(18)
  doc.text('Cost Reduction Program', 14, 14)
  doc.setFontSize(9)
  doc.text(`${title} · Production Control`, 14, 22)
  doc.setTextColor(70, 84, 98)
  doc.setFontSize(8)
  const period = filters.dateFrom || filters.dateTo ? `Período: ${filters.dateFrom ? formatDate(filters.dateFrom) : 'início'} a ${filters.dateTo ? formatDate(filters.dateTo) : 'hoje'}` : 'Período: consolidado disponível'
  doc.text(period, 14, 40)
  return doc
}

function finish(doc: jsPDF, type: ReportType): GeneratedPdf {
  const stamp = new Date().toISOString().slice(0, 10)
  const fileName = `cost-reduction-${type}-${stamp}.pdf`
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setFontSize(7)
    doc.setTextColor(110, 123, 136)
    doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')} · Página ${page}/${pages}`, 14, 200)
  }
  return { blob: doc.output('blob'), fileName, name: `${reportLabels[type]} · ${stamp}` }
}

export function generateReportPdf(data: AppSnapshot, filters: ReportFilterRequest): GeneratedPdf {
  const title = filters.reportTitle ?? reportLabels[filters.type]
  const doc = createDocument(title, filters)
  if (filters.type === 'executive-summary') {
    const selectedMonths = monthlyRowsForPeriod(data, filters)
    const target = selectedMonths.reduce((sum, month) => sum + month.target, 0)
    const forecast = selectedMonths.reduce((sum, month) => sum + month.forecast, 0)
    const actual = selectedMonths.reduce((sum, month) => sum + month.actual, 0)
    doc.setTextColor(22, 48, 72); doc.setFontSize(11)
    doc.text(`Target: ${formatBRL(target)}`, 14, 52); doc.text(`Forecast: ${formatBRL(forecast)}`, 102, 52); doc.text(`Actual: ${formatBRL(actual)}`, 196, 52)
    autoTable(doc, { startY: 61, head: [['Squad', 'Líder', 'Ideias', 'LI4', 'LI5', 'Saving', 'Performance']], body: [...data.squads].sort((a, b) => b.saving - a.saving).map((squad) => [squad.name, squad.leader, squad.ideasCount, squad.approvedCount, squad.implementedCount, formatBRL(squad.saving), `${squad.performance}%`]), styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [0, 102, 179] }, alternateRowStyles: { fillColor: [244, 248, 251] } })
  }
  if (filters.type === 'ideas') {
    const metrics = buildReportMetrics(data, filters)
    doc.setTextColor(22, 48, 72); doc.setFontSize(10)
    doc.text(`${metrics.totalIdeas} ideias`, 14, 51); doc.text(`Forecast: ${formatBRL(metrics.forecast)}`, 70, 51); doc.text(`Aprovado: ${formatBRL(metrics.approved)}`, 158, 51); doc.text(`Sem saving: ${metrics.withoutSaving}`, 246, 51)
    const rows = filterReportIdeas(data, filters)
    autoTable(doc, { startY: 58, head: [['MBI', 'Ideia', 'Status', 'Tipo', 'Squad', 'Responsável', 'Saving esperado', 'Implementação']], body: rows.map((idea) => [idea.mbiId ?? 'MBI pendente', idea.title, idea.status, idea.type, data.squads.find((squad) => squad.id === idea.squadId)?.name ?? '-', idea.owner, idea.expectedSavingKnown===false?'Não informado':formatBRL(idea.expectedSaving), formatDate(idea.plannedImplementation)]), styles: { fontSize: 7, cellPadding: 2.4 }, headStyles: { fillColor: [0, 102, 179] }, columnStyles: { 1: { cellWidth: 56 }, 5: { cellWidth: 42 } } })
  }
  if (filters.type === 'saving-mce') {
    const rows = monthlyRowsForPeriod(data, filters)
    autoTable(doc, { startY: 48, head: [['Mês', 'Target', 'Expected', 'Forecast', 'Actual', 'Variação F × A', 'Target acumulado', 'Actual acumulado']], body: rows.map((month) => [month.month, formatBRL(month.target), formatBRL(month.expected), formatBRL(month.forecast), formatBRL(month.actual), formatBRL(month.actual - month.forecast), formatBRL(month.cumulativeTarget), formatBRL(month.cumulativeActual)]), styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [0, 102, 179] }, alternateRowStyles: { fillColor: [244, 248, 251] } })
  }
  if (filters.type === 'actions') {
    const rows = data.actions.filter((action) => (!filters.dateFrom || action.dueDate >= filters.dateFrom!) && (!filters.dateTo || action.dueDate <= filters.dateTo!) && (!filters.squadId || action.squadId === filters.squadId) && (!filters.actionStatus || action.status === filters.actionStatus) && (!filters.priority || action.priority === filters.priority))
    autoTable(doc, { startY: 48, head: [['Ação', 'Origem', 'Squad', 'Responsável', 'Prioridade', 'Status', 'Vencimento']], body: rows.map((action) => [action.description, action.origin, data.squads.find((squad) => squad.id === action.squadId)?.name ?? '-', action.owner, action.priority, action.status, formatDate(action.dueDate)]), styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [0, 102, 179] }, columnStyles: { 0: { cellWidth: 68 }, 3: { cellWidth: 48 } } })
  }
  if(filters.type==='executive-summary')appendAnnualCredits(doc,data)
  const generated = finish(doc, filters.type)
  return { ...generated, name: `${title} · ${new Date().toISOString().slice(0, 10)}` }
}
