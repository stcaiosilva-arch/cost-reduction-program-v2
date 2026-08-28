import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { applyUiScale, getStoredUiScale, UI_SCALE_STORAGE_KEY, type UiScale } from '../appearance'
import { AppearanceContext } from './AppearanceContext'

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState<UiScale>(getStoredUiScale)

  useLayoutEffect(() => {
    applyUiScale(scale)
    try {
      localStorage.setItem(UI_SCALE_STORAGE_KEY, scale)
    } catch {
      // The preference still works for this session when storage is unavailable.
    }
  }, [scale])

  const value = useMemo(() => ({ scale, setScale }), [scale])

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
}
