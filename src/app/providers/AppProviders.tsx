import type { ReactNode } from 'react'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './AuthProvider'
import { DataProvider } from './DataProvider'
import { AppearanceProvider } from './AppearanceProvider'
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher'

function SessionData({children}:{children:ReactNode}) {
  const {profile}=useAuth()
  return <DataProvider key={`${profile?.id}:${profile?.role}`}>{children}<DevRoleSwitcher/><Toaster position="top-right" toastOptions={{ duration:3500, style:{borderRadius:'12px',color:'#1c2733'} }}/></DataProvider>
}
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AppearanceProvider>
      <AuthProvider>
        <SessionData>{children}</SessionData>
      </AuthProvider>
    </AppearanceProvider>
  )
}
