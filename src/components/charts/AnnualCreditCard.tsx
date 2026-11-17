import type { AppSnapshot } from '../../types/domain'
import { Card, CardHeader } from '../ui/Card'
import { formatBRL } from '../../lib/utils/formatters'

export function AnnualCreditCard({data,squadId}:{data:AppSnapshot;squadId?:string}) {
  const summary=data.annualCredits
  if(!summary)return null
  const squads=summary.squads.filter(s=>!squadId||s.squadId===squadId).sort((a,b)=>b.approved-a.approved)
  return <Card className="mb-4"><CardHeader title={`Crédito anual de aprovação · ${summary.year}`} subtitle="Regra 2026 → 2027 · parcelas iguais entre squads de destino · composições homologadas"/>
    <p className="mb-3 text-sm">{squadId?formatBRL(squads.reduce((sum,s)=>sum+s.approved,0)):formatBRL(summary.total)} aprovado{!squadId&&` · ${summary.ideas} ideias únicas`}. O novo exercício não reaproveita créditos do ano anterior.</p>
    {squads.length?<table className="w-full text-sm"><thead><tr><th className="text-left">Squad</th><th>Meta do exercício</th><th>Crédito aprovado</th></tr></thead><tbody>{squads.map(s=><tr key={s.squadId}><td>{data.squads.find(x=>x.id===s.squadId)?.name??s.squadId}</td><td className="text-center">{formatBRL(s.value)}</td><td className="text-center">{formatBRL(s.approved)}</td></tr>)}</tbody></table>:<p className="text-sm">Composição e metas deste exercício ainda não homologadas.</p>}
    <p className="mt-3 text-xs text-slate-500">Esta apuração contém as aprovações registradas pela nova regra. O acervo histórico e o realizado financeiro/MCE têm apurações próprias.</p>
  </Card>
}
