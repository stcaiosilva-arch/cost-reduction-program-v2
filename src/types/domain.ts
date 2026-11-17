import type { UserRole } from './auth'
export type { UserRole } from './auth'
export type IdeaType = 'Package' | 'Parts' | 'Process'
export type IdeaStatus = 'Brainstorm (LI1)' | 'Registrada (LI2)' | 'Com Saving Estimado (LI3)' | 'Aprovadas (LI4)' | 'Implementadas (LI5)' | 'Rejeitadas (LI6)'
export type Priority = 'Baixa' | 'Média' | 'Alta' | 'Crítica'
export type Risk = 'Baixo' | 'Médio' | 'Alto'
export type ActionStatus = 'Open' | 'In Progress' | 'Blocked' | 'Completed' | 'Cancelled'
export type MbiStatus = 'Not Started' | 'Pending' | 'In Progress' | 'Registered' | 'Validated' | 'Issue'
export type MeetingType = 'Brainstorm' | 'Out of Doors' | 'Follow Up' | 'General'
export type ReportType = 'executive-summary' | 'ideas' | 'saving-mce' | 'actions'
export type ReportStatus = 'generating' | 'completed' | 'failed'

export interface Profile {
  managementArea?: string
  id: string
  name: string
  username?: string
  programFunction?: 'Key Person' | 'Scrum Master' | 'Squad Member' | 'Gerência'
  email: string
  role: UserRole
  department: string
  squadId?: string
  active: boolean
}

export interface SquadMember {
  id: string
  profileId?: string
  name: string
  department: string
  role: string
  active: boolean
  joinedAt: string
}

export interface Squad {
  id: string
  name: string
  leader: string
  members: SquadMember[]
  departments: string[]
  target: number
  saving: number
  ideasCount: number
  approvedCount: number
  implementedCount: number
  meetingsCount: number
  openActions: number
  performance: number
}

export interface StatusHistory {
  id: string
  status: IdeaStatus
  date: string
  author: string
  note: string
}

export type IdeaAttachmentKind = 'before' | 'after' | 'general'

export interface IdeaAttachment {
  id: string
  ideaId: string
  kind: IdeaAttachmentKind
  fileName: string
  storagePath: string
  mimeType: string
  sizeBytes: number
  createdAt: string
  previewUrl?: string
}

export interface IdeaEvidence {
  before?: IdeaAttachment
  after?: IdeaAttachment
}

export type IdeaEvidenceChange = File | null | undefined

export interface IdeaEvidenceChanges {
  before?: IdeaEvidenceChange
  after?: IdeaEvidenceChange
}

export interface Idea {
  origin?: { year: number; squadId: string; recordedAt: string }
  historical?: import('./ideaHistory').HistoricalProvenance
  partNumbers?: string[]
  annualApproval?: import('./ideaHistory').AnnualApproval
  id: string
  mbiId?: string
  title: string
  description: string
  category: string
  type: IdeaType
  status: IdeaStatus
  squadId: string
  department: string
  owner: string
  ownerProfileId?: string
  creator: string
  expectedSavingKnown?: boolean
  packageRevisionId?: string
  proposalDetails?: { currentSituation: string; proposedImprovement: string; expectedBenefit: string; application: Record<string,string>; employeeId?:string }
  expectedSaving: number
  approvedSaving: number
  forecastSaving: number
  actualSaving: number
  createdAt: string
  submittedAt?: string
  plannedImplementation: string
  actualImplementation?: string
  mceMethod?: import('./mce').MceMethod
  mceAnnualSaving?: number
  mceBpAnnualVolume?: number | null
  validation: string
  priority: Priority
  risk: Risk
  tags: string[]
  comments: number
  attachments: number
  history: StatusHistory[]
}

export interface MonthlySaving {
  month: string
  monthNumber: number
  target: number
  expected: number
  forecast: number
  actual: number
  cumulativeTarget: number
  cumulativeForecast: number
  cumulativeActual: number
}

export interface Meeting {
  id: string
  title: string
  squadId: string
  type: MeetingType
  date: string
  time: string
  participants: string[]
  agenda: string[]
  notes: string
  minutes: string
  status: 'Agendada' | 'Concluída' | 'Cancelada'
}

export interface ProgramAction {
  id: string
  description: string
  origin: 'Reunião' | 'Ideia' | 'Programa' | 'MBI' | 'MCE'
  meetingId?: string
  ideaId?: string
  squadId: string
  owner: string
  priority: Priority
  status: ActionStatus
  dueDate: string
  completedAt?: string
}

export interface MbiTracking {
  id: string
  ideaId: string
  status: MbiStatus
  owner: string
  plannedDate: string
  registeredAt?: string
  pending: string
  note: string
  slaDays: number
}

export interface NotificationItem {
  id: string
  title: string
  message: string
  type: 'info' | 'success' | 'warning' | 'critical'
  date: string
  read: boolean
  audience?: 'ADMIN'
  recipientId?: string
  squadId?: string
  readBy?: string[]
  href?: string
}

export interface ReportFilterRequest {
  type: ReportType
  dateBasis?: 'created' | 'approved' | 'implemented' | 'origin'
  template?: 'management' | 'squad' | 'person' | 'idea-type' | 'semester'
  reportTitle?: string
  dateFrom?: string
  dateTo?: string
  squadId?: string
  ownerProfileId?: string
  ownerName?: string
  category?: string
  ideaType?: IdeaType
  ideaStatus?: IdeaStatus
  actionStatus?: ActionStatus
  priority?: Priority
}

export interface GeneratedReport {
  id: string
  type: ReportType
  name: string
  filters: ReportFilterRequest
  status: ReportStatus
  generatedBy: string
  generatedByName: string
  fileName?: string
  filePath?: string
  mimeType: string
  sizeBytes?: number
  error?: string
  createdAt: string
  completedAt?: string
}

export interface DashboardSummary {
  target: number
  forecast: number
  actual: number
  achievement: number
  gap: number
  totalIdeas: number
  brainstorm: number
  registered: number
  savingEstimated: number
  approved: number
  implemented: number
  openActions: number
}

export interface AppSnapshot {
  annualCredits?: { year: number; total: number; ideas: number; squads: { squadId: string; value: number; approved: number }[] }
  year?: number
  mce?: import('./mce').MceState
  profiles: Profile[]
  squads: Squad[]
  ideas: Idea[]
  monthlySavings: MonthlySaving[]
  meetings: Meeting[]
  actions: ProgramAction[]
  mbi: MbiTracking[]
  notifications: NotificationItem[]
  generatedReports: GeneratedReport[]
}

export type IdeaDraft = Omit<Idea, 'id' | 'code' | 'history' | 'comments' | 'attachments'>

export type ImportDomain = 'departments' | 'squads' | 'members' | 'ideas' | 'forecasts' | 'actuals' | 'mbi' | 'meetings' | 'attendees' | 'actions'
export type ImportIssueSeverity = 'error' | 'warning'

export interface ImportIssue {
  severity: ImportIssueSeverity
  domain: ImportDomain
  row: number
  field?: string
  message: string
}

export interface ImportSheet {
  name: string
  headers: string[]
  rows: Record<string, unknown>[]
}

export interface ImportSheetMapping {
  sheetName: string
  domain: ImportDomain | ''
  columns: Record<string, string>
}

export type ImportRecord = Record<string, string | number | boolean | null>
export type ProgramImportPayload = Record<ImportDomain, ImportRecord[]>

export interface ImportPreview {
  totalRows: number
  inserts: Record<ImportDomain, number>
  updates: Record<ImportDomain, number>
  issues: ImportIssue[]
}

export interface ImportCommitRequest {
  fileName: string
  fileHash: string
  payload: ProgramImportPayload
  warningsAccepted: boolean
  warningCount?: number
}

export interface ImportJob {
  id: string
  fileName: string
  fileHash: string
  status: 'completed' | 'failed'
  totalRows: number
  insertedRows: number
  updatedRows: number
  warningCount: number
  createdByName: string
  createdAt: string
  completedAt?: string
  error?: string
}

export interface ResetPreview {
  enabled: boolean
  counts: Record<string, number>
}

export interface ResetResult {
  deleted: Record<string, number>
  removedFiles: number
  storageWarnings: string[]
}
