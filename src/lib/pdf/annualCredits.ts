import type { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { AppSnapshot } from '../../types/domain'
import { formatBRL } from '../utils/formatters'

export function appendAnnualCredits(doc:jsPDF,data:AppSnapshot) {
  const summary=data.annualCredits
  if(!summary)return
  doc.addPage();doc.setFontSize(15);doc.setTextColor(22,48,72)
  doc.text(`Crédito anual de aprovação · ${summary.year}`,14,20)
  doc.setFontSize(9)
  doc.text(`Regra 2026–2027 · ${summary.ideas} ideias únicas · total ${formatBRL(summary.total)}`,14,29)
  doc.text('Apuração anual completa da nova regra; separada do realizado financeiro/MCE e do acervo histórico.',14,36)
  autoTable(doc,{startY:44,head:[['Squad','Meta do exercício','Crédito aprovado']],body:summary.squads.map(s=>[data.squads.find(x=>x.id===s.squadId)?.name??s.squadId,formatBRL(s.value),formatBRL(s.approved)]),styles:{fontSize:9},headStyles:{fillColor:[0,102,179]}})
}
