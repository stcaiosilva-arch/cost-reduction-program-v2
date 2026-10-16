import { volumeDimensions, type BusinessPlanEntry, type PartVolumeImportPayload, type PartVolumeMappingRule } from '../../types/part-volume'
import { buildBusinessPlanMatchKey, normalizeAttributes, normalizePartNumber, normalizeValue } from './normalizer'
export function validateMapping(rule: PartVolumeMappingRule) {
  if (!rule.id || !rule.sourceValue.trim() || !rule.notes.trim() || !Number.isFinite(rule.priority) ||
    (rule.kind === 'alias' && !rule.normalizedValue.trim()) ||
    (rule.kind === 'alias' && [rule.sourceValue,rule.normalizedValue,rule.targetValue].some(v=>['ANY','UNKNOWN','EMPTY','NOT_APPLICABLE'].includes(normalizeValue(v)))) ||
    (rule.kind === 'share' && (rule.share === null || !Number.isFinite(rule.share) || rule.share < 0 || rule.share > 1)))
    throw new Error('Regra inválida: informe origem, destino/share, prioridade e justificativa.')
}
export function validateBusinessPlan(entries: BusinessPlanEntry[]): {errors:string[]; warnings:string[]} {
  const errors:string[] = [], warnings:string[] = [], keys = new Set<string>()
  for (const e of entries) {
    if (!Number.isInteger(e.year) || e.year < 1900 || e.year > 2200) errors.push(`Ano inválido: ${e.id}`)
    if (e.monthlyVolumes.length !== 12 || e.monthlyVolumes.some(v => v !== null && (!Number.isFinite(v) || v < 0)) ||
      (e.annualVolume !== null && (!Number.isFinite(e.annualVolume) || e.annualVolume < 0))) errors.push(`Volume inválido: ${e.id}`)
    if (e.rowKind === 'DETAIL') {
      const key = `${e.year}|${buildBusinessPlanMatchKey(normalizeAttributes(e,[]))}`
      if (keys.has(key)) errors.push(`DETAIL duplicado: ${key}`)
      keys.add(key)
      if (e.annualVolume === null && e.monthlyVolumes.some(v => v === null)) errors.push(`Volume anual e meses incompletos: ${e.id}`)
    }
    if (e.monthlyVolumes.every(v => v !== null) && e.annualVolume !== null) {
      const diff = Math.abs(e.monthlyVolumes.reduce<number>((s,v)=>s+v!,0)-e.annualVolume)
      if (diff > 0.001) warnings.push(`${e.id}: soma mensal difere do TOTAL em ${diff}${diff <= 1 ? ' (arredondamento)' : ''}; soma mensal prevalece.`)
    }
  }
  const details = entries.filter(e=>e.rowKind==='DETAIL')
  for (const total of entries.filter(e=>e.rowKind!=='DETAIL')) {
    const subset = details.filter(d => d.year === total.year && volumeDimensions.every(k => !total[k] || ['ANY','UNKNOWN','EMPTY'].includes(normalizeValue(total[k])) || normalizeValue(total[k]) === normalizeValue(d[k])))
    if (subset.length && subset.every(d=>d.annualVolume!==null) && total.annualVolume!==null) {
      const sum=subset.reduce((s,d)=>s+d.annualVolume!,0)
      if (Math.abs(sum-total.annualVolume)>0.001) warnings.push(`${total.id}: detalhe ${sum} difere do ${total.rowKind} ${total.annualVolume}.`)
    }
  }
  return {errors,warnings}
}
export function validatePayload(payload: PartVolumeImportPayload) {
  const {errors,warnings} = validateBusinessPlan(payload.businessPlan)
  const parts = new Map(payload.parts.map(p=>[p.id,p])), configs = new Set(payload.configurations.map(c=>c.id))
  if(payload.job.kind==='ppl' && (!payload.parts.length||payload.businessPlan.length) || payload.job.kind==='bp' &&
    (!payload.businessPlan.some(e=>e.rowKind==='DETAIL')||payload.parts.length||payload.configurations.length||payload.applications.length)) errors.push('Conteúdo incompatível com o tipo de importação.')
  for(const item of [...payload.parts,...payload.configurations,...payload.applications,...payload.businessPlan]) if(item.sourceImportId!==payload.job.id)errors.push('Registro vinculado a versão de importação diferente.')
  if(payload.businessPlan.some(e=>e.year!==payload.job.year))errors.push('Ano BP inconsistente com a importação.')
  const searchKeys = new Map<string,string>()
  for (const p of payload.parts) {
    if (!p.partNumber.trim() || p.searchKey!==normalizePartNumber(p.partNumber)) errors.push('PN ou chave de pesquisa inválida.')
    const original=searchKeys.get(p.searchKey)
    if (original && original!==p.partNumber) warnings.push(`Colisão de pesquisa PN: ${original} / ${p.partNumber}; selecione explicitamente.`)
    searchKeys.set(p.searchKey,p.partNumber)
  }
  const pairs=new Map<string,number>()
  for (const a of payload.applications) {
    if (!parts.has(a.partId) || !configs.has(a.vehicleConfigurationId) || !Number.isFinite(a.quantityPerVehicle) || a.quantityPerVehicle<=0) errors.push(`Aplicação inválida: ${a.id}`)
    const key=JSON.stringify([a.partId,a.vehicleConfigurationId])
    if (pairs.has(key)) errors.push(`Aplicação repetida ou quantidade conflitante: ${a.id}`)
    pairs.set(key,a.quantityPerVehicle)
  }
  return {errors:[...new Set(errors)],warnings:[...new Set(warnings)]}
}
