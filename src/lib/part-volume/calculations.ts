import { extraDimensions,volumeDimensions, type PartVolumeData, type PartVolumeCalculationResult, type PartVolumeCalculationItem, type VolumeConfidence } from '../../types/part-volume'
import { buildBusinessPlanMatchKey, isUnknown, normalizeAttributes, normalizeValue } from './normalizer'
import { createConfigMatcher, missingGranularity } from './matcher'
import { deduplicateMatches } from './grouping'
import { evaluateConfidence } from './confidence'

export function calculatePartAnnualVolume(data: PartVolumeData, year: number): PartVolumeCalculationResult {
  const normalizationLog = new Set<string>(), warnings: string[] = [], assumptions: string[] = []
  const configs = data.configurations.map(c => ({ ...c, ...normalizeAttributes(c, data.rules, normalizationLog) }))
  const configById = new Map(configs.map(c => [c.id, c]))
  const candidateConfigs=createConfigMatcher(configs)
  const applicationsByConfig=deduplicateMatches(data.applications,a=>a.vehicleConfigurationId)
  const entries = data.businessPlan.filter(e => e.year === year && e.rowKind === 'DETAIL').map(e => ({ ...e, ...normalizeAttributes(e, data.rules, normalizationLog),
    originalKey:buildBusinessPlanMatchKey(normalizeAttributes(e,[])) }))
  // Classes widen matching, never collapse distinct source BP detail rows (e.g. 6AT vs CVT).
  const bpGroups = deduplicateMatches(entries,entry=>entry.originalKey)
  const originalEntries=new Map(data.businessPlan.map(e=>[e.id,e]))
  const matchedApplications = new Set<string>()
  const matches: PartVolumeCalculationItem[] = []
  for (const [matchKey, group] of bpGroups) {
    const entry = group[0]
    const universe=candidateConfigs(entry)
    const apps = universe.flatMap(c=>applicationsByConfig.get(c.id)??[])
    if (!apps.length) continue
    apps.forEach(a => matchedApplications.add(a.id))
    const itemWarnings: string[] = [], itemAssumptions: string[] = []
    let confidence: VolumeConfidence = apps.length > 1 ? 'AGGREGATED' : 'EXACT'
    let factor = 1
    const quantities = new Set(apps.map(a => a.quantityPerVehicle))
    const quantity = quantities.size === 1 ? apps[0].quantityPerVehicle : null
    if (group.length > 1) { confidence = 'AMBIGUOUS'; itemWarnings.push('Possível duplicidade: mais de uma linha DETAIL possui a mesma chave BP.') }
    if (quantity === null || !Number.isFinite(quantity) || quantity <= 0) { confidence = 'AMBIGUOUS'; itemWarnings.push('Quantidades por veículo conflitantes ou inválidas; nenhuma distribuição foi presumida.') }
    const appConfigs = apps.map(a => configById.get(a.vehicleConfigurationId)!)
    const unknown = appConfigs.some(c => volumeDimensions.some(d => isUnknown(c[d])) || extraDimensions.some(d=>isUnknown(c[d]??'')&&!isUnknown(entry[d]??'')&&entry[d]!=='ANY'))
    if (unknown && confidence !== 'AMBIGUOUS') { confidence = 'UNRESOLVED'; itemWarnings.push('Dimensão PPL desconhecida. Informe um valor ou ANY explicitamente.') }
    const missing = [...new Set(appConfigs.flatMap(c => missingGranularity(c, entry)))]
    if (missing.length && confidence !== 'AMBIGUOUS') {
      const job = data.imports.find(j => j.id === data.part.sourceImportId)
      const appliedIds=new Set(apps.map(a=>a.vehicleConfigurationId))
      const covered = job?.coverageComplete && universe.length > 0 && universe.every(c => appliedIds.has(c.id)) && !unknown
      if (!covered) {
        // A share can estimate a single canonical subset. Multiple distinct subsets require a distribution model.
        const subsets = new Set(appConfigs.map(c => JSON.stringify(missing.map(d => c[d]))))
        let conflictingShares=false
        const shares = missing.map(d => {
          const candidates=data.rules.filter(r => r.kind === 'share' && r.active && r.dimension === d &&
            appConfigs.every(c => normalizeValue(c[d]) === normalizeValue(r.sourceValue))).sort((a,b) => b.priority-a.priority || a.id.localeCompare(b.id))
          if(candidates[0]&&new Set(candidates.filter(r=>r.priority===candidates[0].priority).map(r=>r.share)).size>1)conflictingShares=true
          return candidates[0]
        })
        if (!conflictingShares && !unknown && missing.length === 1 && subsets.size === 1 && shares.every(r => r && r.share !== null && r.share >= 0 && r.share <= 1 && r.notes.trim())) {
          factor = shares.reduce((product, rule) => product * rule!.share!, 1)
          confidence = 'ESTIMATED'
          shares.forEach(r => itemAssumptions.push(`${r!.dimension} ${r!.sourceValue}: share ${r!.share} — ${r!.notes} [${r!.id}]`))
        } else { confidence = conflictingShares?'AMBIGUOUS':'UNRESOLVED'; itemWarnings.push(conflictingShares?'Premissas de share conflitantes na mesma prioridade.':`BP sem granularidade para ${missing.join(', ')}; cobertura integral não comprovada.`) }
      }
    }
    const allMonths = entry.monthlyVolumes.length === 12 && entry.monthlyVolumes.every(v => v !== null && Number.isFinite(v) && v >= 0)
    const annual = allMonths ? entry.monthlyVolumes.reduce<number>((s,v) => s + v!, 0) : entry.annualVolume
    if (annual === null || !Number.isFinite(annual) || annual < 0 || (quantity!==null&&!Number.isFinite(annual*quantity*factor))) { if(confidence!=='AMBIGUOUS')confidence = 'UNRESOLVED'; itemWarnings.push('Volume anual BP ausente, inválido ou demanda fora do limite numérico.') }
    if (allMonths && entry.annualVolume !== null && Math.abs(annual! - entry.annualVolume) > 0.001) itemWarnings.push(`TOTAL informado ${entry.annualVolume} difere da soma mensal ${annual}; cálculo usa soma dos meses.`)
    const resolved = ['EXACT','AGGREGATED','ESTIMATED'].includes(confidence)
    matches.push({ businessPlanEntryId: entry.id, matchKey, attributes: originalEntries.get(entry.id)!, vehicleVolume: annual,
      quantityPerVehicle: quantity, shareFactor:factor, partVolume: resolved ? annual! * quantity! * factor : null,
      monthlyPartVolume: Array.from({length:12}, (_,i) => resolved && entry.monthlyVolumes[i] != null ? entry.monthlyVolumes[i]! * quantity! * factor : null),
      sourceApplications: apps.map(a => a.id), confidence, warnings: itemWarnings, assumptions: itemAssumptions })
    warnings.push(...itemWarnings); assumptions.push(...itemAssumptions)
  }
  const unmatched = data.applications.filter(a => !matchedApplications.has(a.id))
  if (unmatched.length) warnings.push(`${unmatched.length} aplicação(ões) sem correspondência BP: ${unmatched.map(a => a.vehicleConfigurationId).join(', ')}`)
  if (!data.applications.length) warnings.push('Part Number sem aplicação PPL.')
  const confidence = evaluateConfidence([...matches.map(m => m.confidence), ...(unmatched.length ? ['NO_MATCH' as const] : [])])
  const complete = data.applications.length > 0 && unmatched.length === 0 && matches.length > 0 && matches.every(m => m.partVolume !== null)
  return { part: data.part, year, annualVehicleVolume: complete ? matches.reduce((s,m) => s+m.vehicleVolume!,0) : null,
    annualPartVolume: complete ? matches.reduce((s,m) => s+m.partVolume!,0) : null,
    resolvedPartVolume: matches.reduce((s,m) => s+(m.partVolume??0),0),
    monthlyPartVolume: Array.from({length:12},(_,i) => complete && matches.every(m => m.monthlyPartVolume[i] !== null) ? matches.reduce((s,m) => s+m.monthlyPartVolume[i]!,0) : null),
    confidence, matches, applications: data.applications, configurations: data.configurations, warnings: [...new Set(warnings)], assumptions: [...new Set(assumptions)],
    normalizationLog: [...normalizationLog], rulesUsed: data.rules.filter(r => [...normalizationLog, ...assumptions].some(l => l.includes(`[${r.id}]`))), imports: data.imports, calculatedAt: new Date().toISOString() }
}
