import type { VolumeConfidence } from '../../types/part-volume'
export function evaluateConfidence(values: VolumeConfidence[]): VolumeConfidence {
  if (!values.length) return 'NO_MATCH'
  return (['AMBIGUOUS', 'UNRESOLVED', 'NO_MATCH', 'ESTIMATED', 'AGGREGATED', 'EXACT'] as const).find(c => values.includes(c)) ?? 'UNRESOLVED'
}
