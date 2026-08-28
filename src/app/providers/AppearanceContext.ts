import { createContext, useContext } from 'react'
import type { UiScale } from '../appearance'

export type AppearanceContextValue = {
  scale: UiScale
  setScale: (scale: UiScale) => void
}

export const AppearanceContext = createContext<AppearanceContextValue | null>(null)

export function useAppearance() {
  const context = useContext(AppearanceContext)
  if (!context) throw new Error('useAppearance deve ser usado dentro de AppearanceProvider.')
  return context
}
