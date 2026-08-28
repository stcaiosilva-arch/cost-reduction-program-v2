import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { UI_SCALE_STORAGE_KEY, getStoredUiScale } from '../appearance'
import { useAppearance } from './AppearanceContext'
import { AppearanceProvider } from './AppearanceProvider'

describe('AppearanceProvider', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.uiScale
  })

  it('usa a escala padrão quando não existe uma preferência válida', () => {
    localStorage.setItem(UI_SCALE_STORAGE_KEY, 'invalid')
    expect(getStoredUiScale()).toBe('default')

    const { result } = renderHook(() => useAppearance(), { wrapper: AppearanceProvider })
    expect(result.current.scale).toBe('default')
    expect(document.documentElement.dataset.uiScale).toBe('default')
  })

  it('restaura uma preferência salva', () => {
    localStorage.setItem(UI_SCALE_STORAGE_KEY, 'large')
    const { result } = renderHook(() => useAppearance(), { wrapper: AppearanceProvider })

    expect(result.current.scale).toBe('large')
    expect(document.documentElement.dataset.uiScale).toBe('large')
  })

  it('aplica e persiste imediatamente uma nova escala', () => {
    const { result } = renderHook(() => useAppearance(), { wrapper: AppearanceProvider })

    act(() => result.current.setScale('extra-large'))

    expect(result.current.scale).toBe('extra-large')
    expect(document.documentElement.dataset.uiScale).toBe('extra-large')
    expect(localStorage.getItem(UI_SCALE_STORAGE_KEY)).toBe('extra-large')
  })
})
