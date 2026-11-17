import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockSnapshot } from '../../mocks/data'
import type { IdeaDraft } from '../../types/domain'
import { AppRouter } from './AppRouter'

const mocks = vi.hoisted(() => ({ data: {} as typeof mockSnapshot, createIdea: vi.fn(), evidence: vi.fn() }))
vi.mock('../providers/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'admin', name: 'Admin', role: 'ADMIN', active: true }, loading: false, signOut: vi.fn() }) }))
vi.mock('../providers/DataProvider', () => ({ useAppData: () => ({ data: mocks.data, loading: false, error: null, reload: vi.fn(), createIdea: mocks.createIdea, getIdeaEvidence: mocks.evidence, saveIdeaEvidence: vi.fn() }) }))
vi.mock('../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }))
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }))

beforeEach(() => {
  localStorage.clear()
  mocks.data = structuredClone(mockSnapshot)
  mocks.evidence.mockResolvedValue({})
  mocks.createIdea.mockImplementation(async (draft: IdeaDraft) => {
    const idea = { ...draft, id: 'idea-route-created', history: [], comments: 0, attachments: 0 }
    mocks.data = { ...mocks.data, ideas: [idea, ...mocks.data.ideas] }
    return idea
  })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Nova ideia: navegação real entre as páginas', () => {
  it('abre pelo botão, salva o cadastro e carrega o detalhe sem erro de módulo', async () => {
    render(<MemoryRouter initialEntries={['/ideas']}><AppRouter /></MemoryRouter>)
    // Every lazy route transforms modules on first use. Wait for each navigation,
    // rather than applying Testing Library's 1s default to later route loads.
    const routeLoaded={timeout:30000}
    await screen.findByRole('heading', { name: 'Monitoramento de ideias' }, routeLoaded)
    fireEvent.click(screen.getAllByRole('button', { name: 'Nova ideia' })[0])
    await screen.findByRole('heading', { name: 'Conte a sua ideia' }, routeLoaded)
    fireEvent.change(screen.getByLabelText(/Título da ideia/), { target: { value: 'Ideia criada pela navegação' } })
    fireEvent.change(screen.getByLabelText(/Descrição/), { target: { value: 'Reduzir desperdício de material.' } })
    fireEvent.click(screen.getByRole('button', { name: /Continuar/ }))
    fireEvent.change(screen.getByLabelText(/Responsável/), { target: { value: 'Ana Silva' } })
    fireEvent.click(screen.getByRole('button', { name: /Continuar/ }))
    fireEvent.click(screen.getByRole('button', { name: /Continuar/ }))
    fireEvent.click(screen.getByRole('button', { name: /Criar ideia/ }))
    expect(await screen.findByRole('link', { name: 'Editar ideia' }, routeLoaded)).toHaveAttribute('href', '/ideas/idea-route-created/edit')
    expect(screen.getByRole('heading', { level: 1, name: 'Ideia criada pela navegação' })).toBeInTheDocument()
    expect(mocks.createIdea).toHaveBeenCalledTimes(1)
  }, 60_000)
})
