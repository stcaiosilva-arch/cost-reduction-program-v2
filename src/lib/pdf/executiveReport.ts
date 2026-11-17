import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { AppSnapshot } from '../../types/domain'
import { formatBRL } from '../utils/formatters'
import { appendAnnualCredits } from './annualCredits'

export function exportExecutiveSummary(data: AppSnapshot) {
  const now = new Date()
  const year = data.year ?? now.getFullYear()
  const throughMonth = year === now.getFullYear() ? now.getMonth() + 1 : year < now.getFullYear() ? 12 : 0
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const annualTarget = data.monthlySavings.reduce((sum, month) => sum + month.target, 0)
  const annualForecast = data.monthlySavings.reduce((sum, month) => sum + month.forecast, 0)
  const actualYtd = data.monthlySavings.filter((month) => month.monthNumber <= throughMonth).reduce((sum, month) => sum + month.actual, 0)
  doc.setFillColor(0, 44, 95); doc.rect(0, 0, 297, 34, 'F')
  doc.setTextColor(255,255,255); doc.setFontSize(18); doc.text('Cost Reduction Program', 14, 15)
  doc.setFontSize(9); doc.text(`Production Control · Executive Summary · ${year}`, 14, 23)
  doc.setTextColor(22,48,72); doc.setFontSize(11)
  doc.text(`Target: ${formatBRL(annualTarget)}`, 14, 46); doc.text(`Forecast: ${formatBRL(annualForecast)}`, 90, 46); doc.text(`Actual YTD: ${formatBRL(actualYtd)}`, 180, 46)
  autoTable(doc, {
    startY: 56, head: [['Squad','Líder','Ideias','LI4','LI5','Saving aprovado','Performance']],
    body: [...data.squads].sort((a,b)=>b.saving-a.saving).map((squad)=>[squad.name,squad.leader,String(squad.ideasCount),String(squad.approvedCount),String(squad.implementedCount),formatBRL(squad.saving),`${squad.performance}%`]),
    styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [0,102,179] }, alternateRowStyles: { fillColor: [244,248,251] },
  })
  doc.setFontSize(8); doc.setTextColor(105,118,130); doc.text('Documento gerado pelo Cost Reduction Program V2 em modo demonstração.', 14, 194)
  appendAnnualCredits(doc,data)
  doc.save(`cost-reduction-executive-summary-${year}.pdf`)
}
