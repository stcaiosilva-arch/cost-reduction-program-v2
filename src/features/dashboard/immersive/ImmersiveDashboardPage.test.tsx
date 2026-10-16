import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { mockSnapshot } from '../../../mocks/data'
import ImmersiveDashboardPage from './ImmersiveDashboardPage'

const state = vi.hoisted(() => ({ data: null as typeof mockSnapshot | null, loading: false, error: null as string | null, reload: vi.fn() }))
vi.mock('../../../app/providers/DataProvider', () => ({ useAppData: () => state }))
vi.mock('../../../app/providers/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'test-user' } }) }))
vi.mock('react-grid-layout', async importOriginal => {
  const actual = await importOriginal<typeof import('react-grid-layout')>()
  return { ...actual, default: ({ children }: { children: ReactNode }) => <div>{children}</div>, useContainerWidth: () => ({ width: 1400, mounted: true, containerRef: { current: null } }) }
})
vi.mock('./EChart', () => ({ EChart: ({ description }: { description: string }) => <div role="img" aria-label={description}/> }))
const workspace = () => <MemoryRouter><ImmersiveDashboardPage/></MemoryRouter>
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  localStorage.clear(); state.data = structuredClone(mockSnapshot); state.loading = false; state.error = null; state.reload.mockReset()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('immersive workspace integration', () => {
  it('keeps exit and navigation available during loading and errors, and supports retry', () => {
    state.loading = true
    const view = render(workspace())
    expect(screen.getByText('Atualizando análises…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeEnabled()
    expect(screen.getByRole('navigation', { name: 'Páginas do dashboard' })).toBeInTheDocument()
    state.loading = false; state.error = 'Falha de conexão'
    view.rerender(workspace())
    expect(screen.getByText('Falha de conexão')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(state.reload).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeEnabled()
  })

  it('retains filters and draft layout across pages and refresh states', () => {
    const view = render(workspace())
    fireEvent.click(screen.getByRole('combobox', { name: 'Filtrar Squads' }))
    fireEvent.click(screen.getByRole('option', { name: state.data!.squads[0].name }))
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Filtrar Squads' }), { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Ideias' }))
    expect(screen.getByText('Ideias na seleção')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Editar layout' }))
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mover ou redimensionar Total de ideias' }), { key: 'ArrowUp', shiftKey: true })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getByRole('status')).toHaveTextContent('Layout salvo')
    const stored = localStorage.getItem('crp-immersive-layout:v1:test-user')
    expect(stored).toContain('"h":2')
    state.loading = true
    view.rerender(workspace())
    state.loading = false
    view.rerender(workspace())
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeInTheDocument()
    expect(screen.getByText('Ideias na seleção')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument()
  })
})
