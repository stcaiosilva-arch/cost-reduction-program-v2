import { useMemo } from 'react'
import { useAuth } from '../app/providers/AuthProvider'
import { getPermissions, hasPermission, type Permission } from '../lib/permissions'

export function usePermissions() {
  const { profile } = useAuth()
  return useMemo(() => ({
    permissions: profile ? getPermissions(profile.role) : new Set<Permission>(),
    can: (permission: Permission) => profile ? hasPermission(profile.role, permission) : false,
  }), [profile])
}
