import type { MockUser, SandboxPermission, UserRole } from '../types/auth'
export const ROLE_LABELS: Record<UserRole, string> = { ADMIN:'Key Person', SQUAD_MEMBER:'Participante', MANAGER:'Gerência' }
export const MOCK_USERS: Record<UserRole, MockUser> = {
  ADMIN: { id:'10000000-0000-4000-8000-000000000001', username:'admin', name:'Ana Administradora', email:'admin@sandbox.local', role:'ADMIN', programFunction:'Key Person', squadId:'', department:'Production Control', active:true, avatarUrl:'/favicon-32x32.png' },
  SQUAD_MEMBER: { id:'10000000-0000-4000-8000-000000000004', username:'participante', name:'Marcos Membro', email:'membro@sandbox.local', role:'SQUAD_MEMBER', programFunction:'Squad Member', squadId:'squad-1', department:'Materials', active:true, avatarUrl:'/favicon-32x32.png' },
  MANAGER: { id:'10000000-0000-4000-8000-000000000005', username:'gerencia', name:'Vera Gerência', email:'gerencia@sandbox.local', role:'MANAGER', programFunction:'Gerência', squadId:'', department:'Quality Assurance', active:true, avatarUrl:'/favicon-32x32.png' },
}
export const ROLE_PERMISSIONS: Record<UserRole, Record<SandboxPermission, boolean>> = {
  ADMIN: { canCreateIdea:true, canApproveIdea:true, canValidateSaving:true, canManageUsers:true, canEditAllSquads:true, canViewDashboards:true },
  SQUAD_MEMBER: { canCreateIdea:true, canApproveIdea:false, canValidateSaving:false, canManageUsers:false, canEditAllSquads:false, canViewDashboards:true },
  MANAGER: { canCreateIdea:false, canApproveIdea:false, canValidateSaving:false, canManageUsers:false, canEditAllSquads:false, canViewDashboards:true },
}
export const MOCK_ROLE_STORAGE_KEY = 'crp-sandbox-role'
export const isUserRole = (value: unknown): value is UserRole => typeof value === 'string' && Object.hasOwn(MOCK_USERS, value)
export function normalizeRole(value: unknown): UserRole {
  if(isUserRole(value)) return value
  return value==='SQUAD_LEADER' ? 'SQUAD_MEMBER' : 'MANAGER'
}
