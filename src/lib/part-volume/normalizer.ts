import { extraDimensions, volumeDimensions, type VolumeAttributes, type VolumeDimension, type PartVolumeMappingRule } from '../../types/part-volume'

export const normalizeValue = (value: unknown): string => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase().replace(/\s+/g, ' ')
export const normalizePartNumber = (value: string) => normalizeValue(value).replace(/\s+/g, '')
export const isUnknown = (value: string) => ['', 'EMPTY', 'UNKNOWN'].includes(normalizeValue(value))

export function normalizeDimension(value: string | undefined, dimension: VolumeDimension, rules: PartVolumeMappingRule[], log?: Set<string>): string {
  let normalized = normalizeValue(value)
  if (isUnknown(normalized) || ['ANY','NOT_APPLICABLE'].includes(normalized)) return normalized || 'EMPTY'
  const candidates = rules.filter(r => r.active && r.kind === 'alias' && r.dimension === dimension &&
    [r.sourceValue, r.targetValue].some(v => normalizeValue(v) === normalized)).sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
  const rule=candidates[0]
  if(rule && new Set(candidates.filter(r=>r.priority===rule.priority).map(r=>normalizeValue(r.normalizedValue))).size>1) {
    log?.add(`${dimension}: conflito de mapping para ${value}; prioridade ${rule.priority}; regras ${candidates.filter(r=>r.priority===rule.priority).map(r=>`[${r.id}]`).join(', ')}`)
    return 'UNKNOWN'
  }
  if (rule) {
    log?.add(`${dimension}: ${value} → ${rule.normalizedValue} [${rule.id}]`)
    normalized = normalizeValue(rule.normalizedValue)
  }
  return normalized || 'EMPTY'
}
export function normalizeAttributes(attributes: VolumeAttributes, rules: PartVolumeMappingRule[], log?: Set<string>): VolumeAttributes {
  return Object.fromEntries([...volumeDimensions, ...extraDimensions].map(d => [d, normalizeDimension(attributes[d], d, rules, log)])) as VolumeAttributes
}
export function buildBusinessPlanMatchKey(attributes: VolumeAttributes) {
  return JSON.stringify([...volumeDimensions, ...extraDimensions.filter(d => !isUnknown(attributes[d] ?? '') && attributes[d] !== 'ANY')].map(d => [d, normalizeValue(attributes[d])]))
}
export const buildApplicationMatchKey = buildBusinessPlanMatchKey
