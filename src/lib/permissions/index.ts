import type { UserRole } from '../../types/domain'
import { ROLE_PERMISSIONS } from '../../mocks/authMocks'
import type { SandboxPermission } from '../../types/auth'

export type Permission = SandboxPermission | 'canEditIdea' | 'canManageSquad' | 'canEditSavings' | 'canManageMCE' | 'canExportReports' | 'canImportData' | 'canResetTestData' | 'partVolume.view' | 'partVolume.manageData' | 'partVolume.importPpl' | 'partVolume.importBusinessPlan' | 'partVolume.manageRules'

const volumeManagerPermissions:Permission[]=['partVolume.view','partVolume.manageData','partVolume.importPpl','partVolume.importBusinessPlan','partVolume.manageRules']

const rolePermissions: Record<UserRole, Permission[]> = {
  ADMIN: ['canCreateIdea', 'canEditIdea', 'canApproveIdea', 'canManageSquad', 'canManageUsers', 'canEditSavings', 'canManageMCE', 'canExportReports', 'canImportData', 'canResetTestData', ...volumeManagerPermissions],
  SQUAD_MEMBER: ['canCreateIdea', 'canEditIdea', 'canExportReports'],
  MANAGER: ['canExportReports', 'partVolume.view'],
}

export const hasPermission = (role: UserRole, permission: Permission) => permission in ROLE_PERMISSIONS[role] ? ROLE_PERMISSIONS[role][permission as SandboxPermission] : rolePermissions[role].includes(permission)
export const getPermissions = (role: UserRole) => new Set<Permission>([...rolePermissions[role], ...Object.entries(ROLE_PERMISSIONS[role]).filter(([,allowed])=>allowed).map(([permission])=>permission as Permission)])
