import type { UserRole } from '../../types/domain'

export type Permission = 'canCreateIdea' | 'canEditIdea' | 'canApproveIdea' | 'canManageSquad' | 'canManageUsers' | 'canEditSavings' | 'canManageMCE' | 'canExportReports' | 'canImportData' | 'canResetTestData' | 'partVolume.view' | 'partVolume.manageData' | 'partVolume.importPpl' | 'partVolume.importBusinessPlan' | 'partVolume.manageRules'

const volumeManagerPermissions:Permission[]=['partVolume.view','partVolume.manageData','partVolume.importPpl','partVolume.importBusinessPlan','partVolume.manageRules']

const rolePermissions: Record<UserRole, Permission[]> = {
  ADMIN: ['canCreateIdea', 'canEditIdea', 'canApproveIdea', 'canManageSquad', 'canManageUsers', 'canEditSavings', 'canManageMCE', 'canExportReports', 'canImportData', 'canResetTestData', ...volumeManagerPermissions],
  PRODUCTION_CONTROL: ['canCreateIdea', 'canEditIdea', 'canApproveIdea', 'canManageSquad', 'canEditSavings', 'canManageMCE', 'canExportReports', 'canImportData', ...volumeManagerPermissions],
  SQUAD_LEADER: ['canCreateIdea', 'canEditIdea', 'canExportReports'],
  SQUAD_MEMBER: ['canCreateIdea', 'canEditIdea'],
  VIEWER: ['canExportReports', 'partVolume.view'],
}

export const hasPermission = (role: UserRole, permission: Permission) => rolePermissions[role].includes(permission)
export const getPermissions = (role: UserRole) => new Set(rolePermissions[role])
