import type { Profile } from './domain'
export type UserRole = 'ADMIN' | 'SQUAD_MEMBER' | 'MANAGER'
export type SandboxPermission = 'canCreateIdea' | 'canApproveIdea' | 'canValidateSaving' | 'canManageUsers' | 'canEditAllSquads' | 'canViewDashboards'
export interface MockUser extends Profile { avatarUrl: string; squadId: string }
