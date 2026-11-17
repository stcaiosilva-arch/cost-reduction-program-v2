import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from './AppShell'

vi.mock('../providers/AuthProvider', () => ({ useAuth: () => ({ profile: { name: 'Production Control Admin', email: 'admin@demo.local', role: 'ADMIN' }, signOut: vi.fn() }) }))
vi.mock('../providers/DataProvider', () => ({ useAppData: () => ({ data: { ideas: [{ id: 'idea-1', title: 'Redução de custos', mbiId: 'MBI-42', owner: 'Ana' }], squads: [{ id: 'squad-1', name: 'Produção', leader: 'Bruno' }], meetings: [], notifications: [] } }) }))
vi.mock('../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }))

describe('AppShell', () => {
  beforeEach(() => localStorage.clear())
  afterEach(cleanup)

  it('restaura e persiste o estado recolhido da sidebar', () => {
    localStorage.setItem('crp-sidebar-collapsed', 'true')
    render(<MemoryRouter initialEntries={['/dashboard']}><Routes><Route element={<AppShell/>}><Route path="dashboard" element={<div>Dashboard content</div>}/></Route></Routes></MemoryRouter>)
    expect(screen.getByAltText('Cost Reduction Program')).toHaveAttribute('src', '/crp-logo-blue.png')
    expect(screen.getByRole('link', { name: 'Importar dados' })).toHaveAttribute('href', '/data-import')
    const sidebar = document.querySelector('.app-sidebar')
    expect(sidebar).toHaveClass('collapsed')
    fireEvent.click(screen.getByLabelText('Expandir navegação'))
    expect(sidebar).not.toHaveClass('collapsed')
    expect(localStorage.getItem('crp-sidebar-collapsed')).toBe('false')
  })

  it('abre a busca com Ctrl+K, encontra registros e navega por teclado', () => {
    render(<MemoryRouter initialEntries={['/dashboard']}><Routes><Route element={<AppShell/>}><Route path="dashboard" element={<div>Dashboard content</div>}/><Route path="ideas/:ideaId" element={<div>Ideia aberta</div>}/></Route></Routes></MemoryRouter>)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const search = screen.getByRole('textbox', { name: 'Buscar no aplicativo' })
    expect(search).toHaveFocus()
    fireEvent.change(search, { target: { value: 'reducao' } })
    expect(screen.getByRole('button', { name: /Redução de custos/ })).toBeInTheDocument()
    fireEvent.keyDown(search, { key: 'Enter' })
    expect(screen.getByText('Ideia aberta')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Busca global' })).not.toBeInTheDocument()
  })

  it('fecha a busca com Escape', () => {
    render(<MemoryRouter initialEntries={['/dashboard']}><Routes><Route element={<AppShell/>}><Route path="dashboard" element={<div>Dashboard content</div>}/></Route></Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir busca global' }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Buscar no aplicativo' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Busca global' })).not.toBeInTheDocument()
  })
})
