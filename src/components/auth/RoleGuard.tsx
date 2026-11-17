import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../app/providers/AuthProvider'
import type { UserRole } from '../../types/auth'
import type { Permission } from '../../lib/permissions'
import { hasPermission as checkPermission } from '../../lib/permissions'
export function ProtectedRoute({allowedRoles,children}:{allowedRoles:UserRole[];children?:ReactNode}) {
  const {profile,loading} = useAuth()
  if(loading)return <p role="status">Carregando sessao...</p>
  if(!profile)return <Navigate to="/login" replace/>
  if(!profile.active||!allowedRoles.includes(profile.role))return <div role="alert" className="p-6">Seu perfil nao tem permissao para acessar esta pagina.</div>
  return children??<Outlet/>
}
export function Can({perform,allowedRoles,children,fallback=null}:{perform?:Permission;allowedRoles?:UserRole[];children:ReactNode;fallback?:ReactNode}) {
  const {profile}=useAuth()
  return profile&&profile.active!==false&&(!perform||checkPermission(profile.role,perform))&&(!allowedRoles||allowedRoles.includes(profile.role))?children:fallback
}
