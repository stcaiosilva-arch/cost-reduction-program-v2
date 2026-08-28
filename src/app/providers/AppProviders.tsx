import type { ReactNode } from 'react'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './AuthProvider'
import { DataProvider } from './DataProvider'
import { AppearanceProvider } from './AppearanceProvider'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AppearanceProvider>
      <AuthProvider>
        <DataProvider>
          {children}
          <Toaster position="top-right" toastOptions={{ duration: 3500, style: { borderRadius: '12px', color: '#1c2733' } }} />
        </DataProvider>
      </AuthProvider>
    </AppearanceProvider>
  )
}
