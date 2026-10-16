import { Card, CardHeader } from '../../components/ui/Card'
import { monthLabels } from '../../lib/part-volume/workbook'
import type { PartVolumeCalculationResult } from '../../types/part-volume'
const formatVolume=(value:number|null)=>value===null?'Não resolvido':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(value)
export function PartVolumeResult({result:r}:{result:PartVolumeCalculationResult}) {
  const configs=new Map(r.configurations.map(c=>[c.id,c]))
  const hasShare=r.matches.some(m=>m.shareFactor!==1)
  return <div className="pv-results">
    <Card><CardHeader title={r.part.partNumber} subtitle={r.part.partName}/><div className="pv-meta"><span>Supplier: {r.part.supplier||'—'}</span><span>EO: {r.part.eoNumber||'—'}</span><span>BP: {r.year}</span></div></Card>
    <Card><span className="pv-eyebrow">ESTIMATED ANNUAL DEMAND</span><div className="pv-demand" data-testid="annual-part-volume">{formatVolume(r.annualPartVolume)} <small>{r.annualPartVolume!==null?'pcs/year':''}</small></div><strong>Confidence: {r.confidence}</strong>
      {r.annualPartVolume===null&&r.resolvedPartVolume>0&&<p>Subtotal resolvido: {formatVolume(r.resolvedPartVolume)} peças. O total completo permanece pendente.</p>}
      {r.warnings.length>0&&<ul className="pv-warnings">{r.warnings.map(w=><li key={w}>{w}</li>)}</ul>}
    </Card>
    <Card><CardHeader title="Business Plan breakdown" subtitle="Cada combinação BP é considerada uma única vez."/><div className="pv-table-wrap"><table><thead><tr><th>Application</th><th>BP volume</th><th>Qty</th>{hasShare&&<th>Share</th>}<th>Part demand</th><th>Confidence</th></tr></thead><tbody>{r.matches.map(m=><tr key={m.matchKey}><td>{[m.attributes.model,m.attributes.market,m.attributes.body,m.attributes.engine,m.attributes.transmission].join(' · ')}</td><td>{formatVolume(m.vehicleVolume)}</td><td>{formatVolume(m.quantityPerVehicle)}</td>{hasShare&&<td>{formatVolume(m.shareFactor)}</td>}<td>{formatVolume(m.partVolume)}</td><td>{m.confidence}</td></tr>)}</tbody><tfoot><tr><th>TOTAL</th><td>{formatVolume(r.annualVehicleVolume)}</td><td/>{hasShare&&<td/>}<th>{formatVolume(r.annualPartVolume)}</th><td/></tr></tfoot></table></div></Card>
    <Card><CardHeader title="Monthly part demand" subtitle="Meses ausentes permanecem sem valor; zero é um resultado válido."/><div className="pv-table-wrap"><table><thead><tr>{monthLabels.map(m=><th key={m}>{m}</th>)}<th>TOTAL</th></tr></thead><tbody><tr>{r.monthlyPartVolume.map((v,i)=><td key={i}>{formatVolume(v)}</td>)}<td>{formatVolume(r.annualPartVolume)}</td></tr></tbody></table></div></Card>
    <Card><details><summary>How was this calculated?</summary><p>Executado em {new Date(r.calculatedAt).toLocaleString('pt-BR')}.</p><h3>Application summary · PPL</h3><ul>{r.applications.map(a=><li key={a.id}>{configs.get(a.vehicleConfigurationId)?.label||a.vehicleConfigurationId} — qty {a.quantityPerVehicle} — configuração {a.vehicleConfigurationId}</li>)}</ul>
      <h3>Fontes e versões</h3><ul>{r.imports.map(j=><li key={j.id}>{j.kind.toUpperCase()} {j.year??''}: {j.fileName} · versão {j.id} · {j.importedAt} · por {j.importedBy} · hash {j.fileHash}</li>)}</ul>
      <h3>Normalizações</h3><ul>{r.normalizationLog.map(l=><li key={l}>{l}</li>)}</ul>{!r.normalizationLog.length&&<p>Sem mappings aplicados; comparação canônica de texto.</p>}
      <h3>Matching e agrupamentos</h3><ul>{r.matches.map(m=><li key={m.matchKey}>BP {m.businessPlanEntryId}: {m.matchKey} · aplicações [{m.sourceApplications.join(', ')}] · {formatVolume(m.vehicleVolume)} × {formatVolume(m.quantityPerVehicle)}{m.shareFactor!==1?` × ${formatVolume(m.shareFactor)} (share)`:''} = {formatVolume(m.partVolume)} · {m.confidence}</li>)}</ul>
      <h3>Premissas</h3>{r.assumptions.length?<ul>{r.assumptions.map(a=><li key={a}>{a}</li>)}</ul>:<p>Nenhuma premissa de distribuição aplicada.</p>}
      {r.rulesUsed.map(rule=><p key={rule.id}>Regra {rule.id} · prioridade {rule.priority} · revisão {rule.updatedAt} · {rule.notes}</p>)}
    </details></Card>
  </div>
}
