import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Idea } from '../../types/domain'
import IdeasLabPage from './IdeasLabPage'

const mocks = vi.hoisted(() => ({ ideas: [] as Idea[] }))
beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn() }))
afterAll(() => vi.unstubAllGlobals())
vi.mock('../../app/providers/DataProvider', () => ({ useAppData: () => ({ data: { ideas: mocks.ideas, squads: [{ id: 'a', name: 'Squad A' }, { id: 'b', name: 'Squad B' }] }, loading: false }) }))
const idea = (id: number, expectedSaving: number, overrides: Partial<Idea> = {}): Idea => ({
  id: String(id), title: `Ideia ${id}`, description: 'Melhoria de operação', category: 'Materiais', type: 'Package', status: 'Brainstorm (LI1)', squadId: 'a', department: 'Produção', owner: 'Ana', creator: 'Admin', expectedSaving, actualSaving: 0, approvedSaving: 0, forecastSaving: 0, createdAt: '2026-01-01', plannedImplementation: '2026-12-01', validation: '', priority: 'Alta', risk: 'Baixo', tags: [], comments: 0, attachments: 0, history: [], ...overrides,
})
afterEach(() => { cleanup(); mocks.ideas = []; window.localStorage.removeItem('idea-lab:visual-style:v1') })
const explore = async () => {
  render(<MemoryRouter><IdeasLabPage/></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Explorar ideias', pressed: false }))
  return await screen.findByRole('table')
}

describe('IdeasLabPage', () => {
  it('combines inclusive monetary bounds with squad and stage filters, keeping totals in sync', async () => {
    mocks.ideas = [idea(1, 100000), idea(2, 500000), idea(3, 500001), idea(4, 200000, { squadId: 'b' })]
    await explore()
    fireEvent.click(screen.getByRole('button', { name: 'Filtros avançados' }))
    fireEvent.change(screen.getByLabelText('Valor mínimo em reais'), { target: { value: '100000' } })
    fireEvent.change(screen.getByLabelText('Valor máximo em reais'), { target: { value: '500000' } })
    fireEvent.change(screen.getByLabelText('Filtrar por squad'), { target: { value: 'a' } })
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).queryByText('Ideia 3')).not.toBeInTheDocument()
    expect(within(table).queryByText('Ideia 4')).not.toBeInTheDocument()
    expect(screen.getByText(/600\.000,00 em saving estimado/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'LI5 · Implementadas' }))
    expect(screen.getByText('Nenhuma ideia nesta seleção')).toBeInTheDocument()
  })

  it('selects the ten highest values before changing display order and resets pagination', async () => {
    mocks.ideas = Array.from({ length: 15 }, (_, index) => idea(index + 1, (index + 1) * 10000))
    await explore()
    fireEvent.click(screen.getByRole('button', { name: 'Filtros avançados' }))
    fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(screen.getByText('11–15 de 15 ideias')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Top 10' }))
    expect(screen.getByText('1–10 de 10 ideias')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Ordenar ideias por valor'), { target: { value: 'asc' } })
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows).toHaveLength(11)
    expect(rows[1]).toHaveTextContent('Ideia 6')
    expect(rows[10]).toHaveTextContent('Ideia 15')
    expect(within(screen.getByRole('table')).queryByText('Ideia 1')).not.toBeInTheDocument()
  })

  it('filters using the selected saving measure, treats zero as a real bound and handles inverted ranges', async () => {
    mocks.ideas = [idea(1, 500000, { actualSaving: 0 }), idea(2, 100000, { actualSaving: 200000 })]
    await explore()
    fireEvent.click(screen.getByRole('button', { name: 'Filtros avançados' }))
    fireEvent.change(screen.getByLabelText('Valor usado no filtro'), { target: { value: 'actualSaving' } })
    fireEvent.change(screen.getByLabelText('Valor máximo em reais'), { target: { value: '0' } })
    expect(within(screen.getByRole('table')).getByText('Ideia 1')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).queryByText('Ideia 2')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Valor mínimo em reais'), { target: { value: '1' } })
    expect(screen.getByText(/O valor mínimo está acima do máximo/)).toBeInTheDocument()
    expect(screen.getByText('Nenhuma ideia nesta seleção')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /Limpar filtros/ })[0])
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3)
  })

  it('preserves search and selection when opening and closing the idea drawer', async () => {
    mocks.ideas = [idea(1, 100000, { title: 'Redução de embalagem' }), idea(2, 200000)]
    await explore()
    fireEvent.change(screen.getByLabelText('Buscar ideias no laboratório'), { target: { value: 'reducao' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir detalhes: Redução de embalagem' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Redução de embalagem')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Buscar ideias no laboratório')).toHaveValue('reducao')
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Fluxo de ideias' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Um fluxo. Todas as oportunidades.' })).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Redução de embalagem/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ideia 2/ })).not.toBeInTheDocument()
  })

  it('switches complete visual experiences without changing the filtered data and persists the choice', async () => {
    mocks.ideas = [idea(1, 100000), idea(2, 200000)]
    const { container, unmount } = render(<MemoryRouter><IdeasLabPage/></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Buscar ideias no laboratório'), { target: { value: 'Ideia 1' } })
    expect(container.querySelector('.ideas-lab')).toHaveClass('il-theme-enterprise-forest')
    fireEvent.click(screen.getByRole('button', { name: 'Estilo visual' }))
    fireEvent.click(screen.getByRole('button', { name: /Innovation Lab/ }))
    expect(container.querySelector('.ideas-lab')).toHaveClass('il-theme-dark-innovation')
    expect(screen.getByLabelText('Buscar ideias no laboratório')).toHaveValue('Ideia 1')
    expect(screen.getByText('1 ideias')).toBeInTheDocument()
    expect(container.querySelector('[data-component-source="aceternity:bento-grid"]')).toBeInTheDocument()
    expect(container.querySelector('[data-component-source="react-bits:spotlight-card"]')).toBeInTheDocument()
    expect(container.querySelector('[data-component-source="magic-ui:number-ticker"]')).toBeInTheDocument()
    expect(window.localStorage.getItem('idea-lab:visual-style:v1')).toBe('innovation-lab')
    fireEvent.click(screen.getByRole('button', { name: 'Estilo visual' }))
    fireEvent.click(screen.getByRole('button', { name: /Modern Analytics/ }))
    expect(container.querySelector('.ideas-lab')).toHaveClass('il-theme-clean-analytics')
    expect(screen.getByLabelText('Buscar ideias no laboratório')).toHaveValue('Ideia 1')
    expect(container.querySelector('[data-component-source="mui-x:data-grid"]')).toBeInTheDocument()
    unmount()
    const second = render(<MemoryRouter><IdeasLabPage/></MemoryRouter>)
    expect(second.container.querySelector('.ideas-lab')).toHaveClass('il-theme-modern-analytics')
  }, 15000)

  it('falls back to Enterprise Forest for an invalid saved preference', () => {
    window.localStorage.setItem('idea-lab:visual-style:v1', 'unknown')
    const { container } = render(<MemoryRouter><IdeasLabPage/></MemoryRouter>)
    expect(container.querySelector('.ideas-lab')).toHaveClass('il-theme-enterprise-forest')
  })
})
