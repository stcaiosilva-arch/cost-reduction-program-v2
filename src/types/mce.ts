import type { Profile } from './domain'

export type MceMethod = 'volume' | 'direct'
export type MceResolution = 'entered' | 'no_production' | 'not_applicable'
export interface MceConfiguration {
  ideaId: string
  method: MceMethod
  annualSaving: number
  annualVolume: number | null
  epiDate: string
  bpYear: number
  monthlyVolumes: number[]
  monthlyValues: number[]
  mismatchReason: string
  notes: string
}
export interface MceForecast {
  ideaId: string
  month: string
  plannedVolume: number
  savingPerUnit: number
  planned: number
  carryOver: number
  method: MceMethod
  basis: MceConfiguration | null
}
export interface MceActualInput {
  ideaId: string
  volume: number | null
  directValue: number | null
  resolution: MceResolution
  overrideValue: number | null
  reason: string
  notes: string
}
export interface MceActual extends MceActualInput {
  month: string
  savingPerUnit: number
  actual: number
}
export interface MceClosure {
  month: string
  status: 'draft' | 'closed'
  revision: number
  closedAt: string | null
  closedBy: string | null
  updatedAt: string
}
export interface MceEvent {
  id: string
  month: string | null
  ideaId: string | null
  action: string
  actor: string
  at: string
  reason: string
  payload?: Record<string, unknown>
}
export interface MceState {
  configurations: MceConfiguration[]
  forecasts: MceForecast[]
  actuals: MceActual[]
  closures: MceClosure[]
  events: MceEvent[]
}
export interface MceSaveMonthRequest {
  month: string
  entries: MceActualInput[]
  close: boolean
  expectedRevision: number
}
export interface MceRepository {
  load(): Promise<MceState>
  configure(configuration: MceConfiguration, actor: Profile): Promise<void>
  saveMonth(request: MceSaveMonthRequest, actor: Profile): Promise<void>
  reopen(month: string, reason: string, expectedRevision: number, actor: Profile): Promise<void>
}
export const emptyMceState = (): MceState => ({ configurations: [], forecasts: [], actuals: [], closures: [], events: [] })
