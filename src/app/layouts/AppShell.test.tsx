import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from './AppShell'

vi.mock('../providers/AuthProvider', () => ({ useAuth: () => ({ profile: { name: 'Production Control Admin', email: 'admin@demo.local', role: 'ADMIN' }, signOut: vi.fn() }) }))
vi.mock('../providers/DataProvider', () => ({ useAppData: () => ({ data: { ideas: [], notifications: [] } }) }))
vi.mock('../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }))

describe('AppShell', () => {
  beforeEach(() => localStorage.clear())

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
})
