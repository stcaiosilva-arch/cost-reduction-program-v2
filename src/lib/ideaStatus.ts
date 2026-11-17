import type { IdeaStatus } from '../types/domain'

export const IDEA_STATUSES = [
  'Brainstorm (LI1)',
  'Registrada (LI2)',
  'Com Saving Estimado (LI3)',
  'Aprovadas (LI4)',
  'Implementadas (LI5)',
  'Rejeitadas (LI6)',
] as const satisfies readonly IdeaStatus[]

export const INITIAL_IDEA_STATUS: IdeaStatus = 'Brainstorm (LI1)'
export const APPROVED_IDEA_STATUS: IdeaStatus = 'Aprovadas (LI4)'
export const IMPLEMENTED_IDEA_STATUS: IdeaStatus = 'Implementadas (LI5)'
export const SAVING_ESTIMATED_IDEA_STATUS: IdeaStatus = 'Com Saving Estimado (LI3)'

const LEGACY_STATUS_MAP: Record<string, IdeaStatus> = {
  Draft: INITIAL_IDEA_STATUS,
  Submitted: 'Registrada (LI2)',
  'Under Analysis': SAVING_ESTIMATED_IDEA_STATUS,
  Validation: SAVING_ESTIMATED_IDEA_STATUS,
  'LI4 Approved': APPROVED_IDEA_STATUS,
  'LI5 Implemented': IMPLEMENTED_IDEA_STATUS,
  'LI6 Rejected': 'Rejeitadas (LI6)',
}

export function normalizeIdeaStatus(value: unknown): IdeaStatus {
  const status = String(value ?? '').trim()
  const code = /^LI([1-6])$/i.exec(status)
  if(code)return IDEA_STATUSES[Number(code[1])-1]
  return IDEA_STATUSES.includes(status as IdeaStatus) ? status as IdeaStatus : LEGACY_STATUS_MAP[status] ?? INITIAL_IDEA_STATUS
}

export const isApprovedIdeaStatus = (status: IdeaStatus) => status === APPROVED_IDEA_STATUS || status === IMPLEMENTED_IDEA_STATUS
