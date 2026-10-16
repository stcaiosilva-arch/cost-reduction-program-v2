import type { EmployeeLink, PackageContext } from '../../types/studio'
import type { Idea, Profile } from '../../types/domain'
export const isProgramManager = (actor: Profile) => actor.active && ['ADMIN','PRODUCTION_CONTROL'].includes(actor.role)
export function requireStudioWriter(actor: Profile) { if (!actor.active || actor.role==='VIEWER') throw new Error('Seu perfil não pode alterar propostas.') }
export function authorizeEmployee(employee: EmployeeLink | undefined, actor: Profile) {
  requireStudioWriter(actor)
  if (!employee?.active) throw new Error('HMC sem vínculo ativo. Solicite a correção do cadastro oficial.')
  if (!isProgramManager(actor) && employee.profileId!==actor.id) throw new Error('Cadastro em nome de outra pessoa é permitido apenas a ADMIN e Production Control.')
  return employee
}
export function canEditStudioIdea(idea: Idea, actor: Profile, squadIds: string[]) { return actor.active && actor.role!=='VIEWER' && (isProgramManager(actor)||squadIds.includes(idea.squadId)) }
export function validatePackageContext(context: PackageContext) {
  if (!context.employeeId || !Number.isInteger(context.year)||context.year<1900||context.year>2200) throw new Error('Confirme colaborador e período da proposta.')
}
