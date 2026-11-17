import ExcelJS from 'exceljs'
import type { AppSnapshot, ReportFilterRequest } from '../../types/domain'
import { formatBRL } from '../../lib/utils/formatters'
import { buildReportMetrics } from './reportModel'

export async function generateReportWorkbook(data: AppSnapshot, filters: ReportFilterRequest) {
  const metrics = buildReportMetrics(data, filters)
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Cost Reduction Program'
  workbook.created = new Date()
  const summary = workbook.addWorksheet('Resumo', { views: [{ showGridLines: false }] })
  summary.columns = [{ width: 28 }, { width: 24 }]
  summary.addRow([filters.reportTitle ?? 'Relatório de Cost Reduction'])
  summary.getCell('A1').font = { bold: true, size: 18, color: { argb: 'FF002C5F' } }
  summary.mergeCells('A1:B1')
  summary.addRows([
    ['Período', `${filters.dateFrom ?? 'Início'} a ${filters.dateTo ?? 'Atual'}`],
    ['Total de ideias', metrics.totalIdeas],
    ['Saving esperado', formatBRL(metrics.expected)],
    ['Saving aprovado', formatBRL(metrics.approved)],
    ['Forecast', formatBRL(metrics.forecast)],
    ['Realizado', formatBRL(metrics.actual)],
    ['Sem saving informado', metrics.withoutSaving],
  ])
  summary.getColumn(1).font = { bold: true, color: { argb: 'FF173B5A' } }

  const details = workbook.addWorksheet('Ideias')
  details.columns = [
    { header: 'MBI', key: 'mbi', width: 19 }, { header: 'Ideia', key: 'title', width: 48 },
    { header: 'Squad', key: 'squad', width: 24 }, { header: 'Responsável', key: 'owner', width: 28 },
    { header: 'Tipo', key: 'type', width: 15 }, { header: 'Categoria', key: 'category', width: 24 },
    { header: 'Status', key: 'status', width: 30 }, { header: 'Esperado', key: 'expected', width: 18 },
    { header: 'Aprovado', key: 'approved', width: 18 }, { header: 'Forecast', key: 'forecast', width: 18 },
    { header: 'Realizado', key: 'actual', width: 18 }, { header: 'Implementação', key: 'implementation', width: 18 },
  ]
  const squads = new Map(data.squads.map((squad) => [squad.id, squad.name]))
  metrics.ideas.forEach((idea) => details.addRow({ mbi: idea.mbiId ?? 'Pendente', title: idea.title, squad: squads.get(idea.squadId) ?? '-', owner: idea.owner, type: idea.type, category: idea.category || '-', status: idea.status, expected: idea.expectedSavingKnown === false ? null : idea.expectedSaving, approved: idea.approvedSaving, forecast: idea.forecastSaving, actual: idea.actualSaving, implementation: idea.plannedImplementation || '-' }))
  details.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  details.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002C5F' } }
  details.autoFilter = { from: 'A1', to: 'L1' }
  details.views = [{ state: 'frozen', ySplit: 1 }]
  for (const column of ['H', 'I', 'J', 'K']) details.getColumn(column).numFmt = 'R$ #,##0.00'
  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
