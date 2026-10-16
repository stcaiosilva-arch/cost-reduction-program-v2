export const volumeDimensions = ['model', 'market', 'body', 'engine', 'transmission'] as const
export const extraDimensions = ['trim', 'specGroup', 'nation', 'bt', 'ec', 'et', 'ft', 'ta', 'ocn', 'version', 'grade', 'extColor', 'intColor'] as const
export type VolumeDimension = typeof volumeDimensions[number] | typeof extraDimensions[number]
// Empty is deliberately not a wildcard. Explicit tokens preserve source semantics.
export type DimensionValue = string // ANY | UNKNOWN | NOT_APPLICABLE | EMPTY | a concrete value
export type VolumeAttributes = Record<typeof volumeDimensions[number], DimensionValue> & Partial<Record<typeof extraDimensions[number], DimensionValue>>
export type VolumeConfidence = 'EXACT' | 'AGGREGATED' | 'ESTIMATED' | 'UNRESOLVED' | 'NO_MATCH' | 'AMBIGUOUS'
export interface PartVolumePart {
  id: string; partNumber: string; searchKey: string; partName: string; supplier: string; eoNumber: string
  group: string; source: string; upgVc: string; code: string; sourceImportId: string
}
export interface PartVolumeVehicleConfig extends VolumeAttributes { id: string; label: string; sourceImportId: string }
export interface PartVolumeApplication { id: string; partId: string; vehicleConfigurationId: string; quantityPerVehicle: number; sourceImportId: string }
export interface BusinessPlanEntry extends VolumeAttributes {
  id: string; year: number; rowKind: 'DETAIL' | 'SUBTOTAL' | 'TOTAL' | 'GRAND_TOTAL'
  monthlyVolumes: (number | null)[]; annualVolume: number | null; sourceImportId: string
  createdAt: string; updatedAt: string
}
export interface PartVolumeMappingRule {
  id: string; kind: 'alias' | 'share'; dimension: VolumeDimension; sourceValue: string
  normalizedValue: string; targetValue: string; share: number | null
  active: boolean; priority: number; notes: string; updatedAt: string
}
export interface PartVolumeImportJob {
  id: string; kind: 'ppl' | 'bp'; year: number | null; fileName: string; fileHash: string
  importedAt: string; importedBy: string; rowCount: number; configurationCount: number; applicationCount: number
  warnings: string[]; status: 'completed'; coverageComplete: boolean
}
export interface PartVolumeImportPayload {
  job: PartVolumeImportJob; parts: PartVolumePart[]; configurations: PartVolumeVehicleConfig[]
  applications: PartVolumeApplication[]; businessPlan: BusinessPlanEntry[]
}
export interface PartVolumeCatalog { years: number[]; rules: PartVolumeMappingRule[]; imports: PartVolumeImportJob[] }
export interface PartVolumeData {
  part: PartVolumePart; configurations: PartVolumeVehicleConfig[]; applications: PartVolumeApplication[]
  businessPlan: BusinessPlanEntry[]; imports: PartVolumeImportJob[]; rules: PartVolumeMappingRule[]
}
export interface PartVolumeCalculationItem {
  businessPlanEntryId: string; matchKey: string; attributes: VolumeAttributes; vehicleVolume: number | null
  quantityPerVehicle: number | null; shareFactor: number; partVolume: number | null; monthlyPartVolume: (number | null)[]
  sourceApplications: string[]; confidence: VolumeConfidence; warnings: string[]; assumptions: string[]
}
export interface PartVolumeCalculationResult {
  part: PartVolumePart; year: number; annualVehicleVolume: number | null; annualPartVolume: number | null
  resolvedPartVolume: number; monthlyPartVolume: (number | null)[]; confidence: VolumeConfidence
  matches: PartVolumeCalculationItem[]; applications: PartVolumeApplication[]; configurations: PartVolumeVehicleConfig[]
  warnings: string[]; assumptions: string[]; normalizationLog: string[]; rulesUsed: PartVolumeMappingRule[]
  imports: PartVolumeImportJob[]; calculatedAt: string
}
export interface PartVolumeImportPreview { payload: PartVolumeImportPayload; errors: string[]; warnings: string[]; inserts: number; updates: number }
