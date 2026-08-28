import type { UserRole } from '../../types/domain'

export type Permission = 'canCreateIdea' | 'canEditIdea' | 'canApproveIdea' | 'canManageSquad' | 'canManageUsers' | 'canEditSavings' | 'canManageMCE' | 'canExportReports'

const rolePermissions: Record<UserRole, Permission[]> = {
  ADMIN: ['canCreateIdea', 'canEditIdea', 'canApproveIdea', 'canManageSquad', 'canManageUsers', 'canEditSavings', 'canManageMCE', 'canExportReports'],
  PRODUCTION_CONTROL: ['canCreateIdea', 'canEditIdea', 'canApproveIdea', 'canManageSquad', 'canEditSavings', 'canManageMCE', 'canExportReports'],
  SQUAD_LEADER: ['canCreateIdea', 'canEditIdea', 'canExportReports'],
  SQUAD_MEMBER: ['canCreateIdea', 'canEditIdea'],
  VIEWER: ['canExportReports'],
}

export const hasPermission = (role: UserRole, permission: Permission) => rolePermissions[role].includes(permission)
export const getPermissions = (role: UserRole) => new Set(rolePermissions[role])
