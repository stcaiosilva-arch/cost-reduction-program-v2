export interface HistoricalRow {
  row: number
  cells: (string | number | boolean | null)[]
}
export interface HistoricalSource {
  hash: string
  fileName: string
  sheet: 'COST SAVING IDEAS (ALL)'
  rows: HistoricalRow[]
}
export interface PersonResolution {
  originalName: string
  originalPersonId?: string
  profileId?: string
  rows?: number[]
  successor: boolean
  reason: string
}
export interface HistoricalDecision {
  key: string
  rows: number[]
  title: string
  status: string
  type: 'Package' | 'Parts' | 'Process'
  squadId: string
  originYear: number | null
  originSquadId?: string
  annualSaving: number | null
  savingMethod?: 'repeated_total' | 'per_pn_sum' | 'manual_total'
  responsibleName: string
  approvedAt?: string
  reason: string
}
export interface HistoricalProvenance {
  sourceHash: string
  sheet: string
  rows: number[]
  originalResponsible: string
  originalSquads: string[]
  lastStatusUpdateYear: number | null
  originYear: number | null
  originSquadId?: string
  ownerProfileId?: string
  originalProfileId?: string
  successor?: { profileId: string; reason: string; actor: string; at: string }
  annualSaving: number | null
  approvedAt?: string
  importedAt: string
  decisionReason: string
  pendingFields?: string[]
  originalStatuses?: string[]
}
export interface YearRoster {
  year: number
  version: string
  referenceDate: string
  reason: string
  memberships: { personId: string; name?: string; squadId: string }[]
  targets: { squadId: string; value: number }[]
  createdAt: string
  actor: string
}
export interface AnnualApproval {
  id: string
  ideaId: string
  approvedAt: string
  recordedAt: string
  year: number
  amount: number
  rule: 'squad-origin-2026-2027'
  originYear: 2026
  originSquadId: string
  originRosterVersion: string
  destinationRosterVersion: string
  representations: { originalId: string; representedBy: string; squadId: string }[]
  shares: { squadId: string; numerator: 1; denominator: number; amount: number }[]
  actor: string
}
export interface IdeaHistoryState {
  version: 1
  revision: number
  source?: HistoricalSource
  resolutions: PersonResolution[]
  decisions: HistoricalDecision[]
  rosters: YearRoster[]
  approvals: AnnualApproval[]
  audit: { at: string; actor: string; action: string; detail: string }[]
}
export interface ReconciliationGroup {
  key: string
  mbiId?: string
  rows: number[]
  title: string
  responsibleNames: string[]
  sourceSquads: string[]
  years: (number | null)[]
  statuses: string[]
  savings: (number | null)[]
  issues: string[]
  importedIdeaId?: string
}
export interface ReconciliationPreview {
  sourceHash: string
  rowCount: number
  groups: ReconciliationGroup[]
  names: { originalName: string; rows: number[]; groups: string[]; squads: string[]; years: (number|null)[]; candidates: { id: string; name: string; squadId?: string; exact: boolean }[] }[]
}
