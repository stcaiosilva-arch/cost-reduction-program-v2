import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppSnapshot, Idea, IdeaEvidence, UserRole } from '../../types/domain'
import { IdeaDetailPage } from './IdeaDetailPage'

const mocks = vi.hoisted(() => ({ data: { ideas: [], squads: [], actions: [], mbi: [], meetings: [], profiles: [], monthlySavings: [], notifications: [], generatedReports: [] } as AppSnapshot, getIdeaEvidence: vi.fn(), role: 'ADMIN' as UserRole, error: null as string | null, reload: vi.fn() }))
vi.mock('../../app/providers/DataProvider', () => ({ useAppData: () => ({ data: mocks.data, loading: false, error: mocks.error, reload: mocks.reload, getIdeaEvidence: mocks.getIdeaEvidence }) }))
vi.mock('../../app/providers/AuthProvider', () => ({ useAuth: () => ({ profile: { role: mocks.role } }) }))
const idea: Idea = { id: 'i1', title: 'Retornar embalagens', description: 'Trocar caixas descartáveis por retornáveis.', type: 'Package', category: 'Embalagem', status: 'Com Saving Estimado (LI3)', squadId: 's1', department: 'Produção', owner: 'Ana', creator: 'Carlos', expectedSaving: 100000, approvedSaving: 80000, forecastSaving: 75000, actualSaving: 40000, createdAt: '2026-01-01', plannedImplementation: '2026-11-01', validation: 'Validar com o time de embalagens', priority: 'Alta', risk: 'Baixo', tags: ['retorno'], comments: 0, attachments: 0, history: [{ id: 'h2', status: 'Com Saving Estimado (LI3)', date: '2026-03-01', author: 'Ana', note: 'Estimativa revisada.' }, { id: 'h1', status: 'Brainstorm (LI1)', date: '2026-01-01', author: 'Carlos', note: 'Oportunidade inicial.' }] }
beforeEach(() => {
  mocks.data.ideas = [{ ...idea }]
  mocks.data.actions = []
  mocks.data.mbi = []
  mocks.error = null
  mocks.role = 'ADMIN'
  mocks.getIdeaEvidence.mockReset().mockResolvedValue({})
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
function Navigation() { const navigate = useNavigate(); return <button onClick={() => navigate('/ideas/i2?tab=evidence')}>Outra ideia</button> }
const show = (tab = '') => render(<MemoryRouter initialEntries={[`/ideas/i1${tab ? `?tab=${tab}` : ''}`]}><Navigation/><Routes><Route path="/ideas/:ideaId" element={<IdeaDetailPage/>}/></Routes></MemoryRouter>)

describe('IdeaDetailPage', () => {
  it('shows the current stage without inferring earlier completions and exposes real history', async () => {
    show()
    expect(screen.getByRole('heading', { name: 'Retornar embalagens' })).toBeInTheDocument()
    const journey = screen.getByRole('region', { name: 'Jornada da ideia' })
    expect(journey.querySelectorAll('[aria-current="step"]')).toHaveLength(1)
    expect(journey.querySelector('[aria-current="step"]')).toHaveTextContent('LI3')
    fireEvent.click(screen.getByRole('tab', { name: 'Histórico' }))
    const panel = await screen.findByRole('tabpanel', { name: 'Histórico' })
    expect(within(panel).getAllByRole('listitem')[0]).toHaveTextContent('Estimativa revisada.')
    fireEvent.click(within(panel).getByRole('button', { name: 'Mais recentes primeiro' }))
    expect(within(panel).getAllByRole('listitem')[0]).toHaveTextContent('Oportunidade inicial.')
  })

  it('changes the financial comparison base and avoids ratios for zero or negative bases', async () => {
    show('saving')
    const panel = screen.getByRole('tabpanel', { name: 'Saving' })
    expect(within(panel).getByText('40%')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Base da comparação'), { target: { value: 'approved' } })
    expect(within(panel).getByText('50%')).toBeInTheDocument()
    expect(within(panel).getByText('-R$ 40.000,00')).toBeInTheDocument()
    cleanup()
    mocks.data.ideas = [{ ...idea, expectedSaving: 0, approvedSaving: -100, actualSaving: -30 }]
    show('saving')
    expect(screen.getByText('Sem base')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Base da comparação'), { target: { value: 'approved' } })
    expect(screen.getByText('Ainda sem uma base positiva.')).toBeInTheDocument()
    expect(screen.getByText('R$ 70,00')).toBeInTheDocument()
    await waitFor(() => expect(mocks.getIdeaEvidence).toHaveBeenCalled())
  })

  it('counts only linked open actions as overdue and filters out completed and cancelled work', async () => {
    const action = { id: 'a1', ideaId: 'i1', description: 'Conferir especificação', origin: 'Ideia' as const, squadId: 's1', owner: 'Ana', priority: 'Alta' as const, status: 'Blocked' as const, dueDate: '2000-01-01' }
    mocks.data.actions = [action, { ...action, id: 'a2', description: 'Concluída no passado', status: 'Completed' }, { ...action, id: 'a3', description: 'Cancelada no passado', status: 'Cancelled' }, { ...action, id: 'a4', ideaId: 'different', description: 'Outra iniciativa' }]
    show('actions')
    const panel = screen.getByRole('tabpanel', { name: 'Acompanhamento' })
    expect(within(panel).queryByText('Outra iniciativa')).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: /Atrasadas/ }))
    expect(within(panel).getByText('Conferir especificação')).toBeInTheDocument()
    expect(within(panel).queryByText('Concluída no passado')).not.toBeInTheDocument()
    expect(within(panel).queryByText('Cancelada no passado')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /1 ação com prazo vencido/ })).toBeInTheDocument()
    await waitFor(() => expect(mocks.getIdeaEvidence).toHaveBeenCalled())
  })

  it('distinguishes evidence loading failures from missing files and allows retry', async () => {
    mocks.getIdeaEvidence.mockRejectedValueOnce(new Error('offline'))
    show('evidence')
    expect(await screen.findByRole('alert')).toHaveTextContent('Os arquivos podem existir.')
    expect(screen.queryByText('Evidência ainda não adicionada')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() => expect(screen.getAllByText('Evidência ainda não adicionada')).toHaveLength(2))
    expect(mocks.getIdeaEvidence).toHaveBeenCalledTimes(2)
  })

  it('supports keyboard tab navigation and keeps mutation links hidden for viewers', async () => {
    mocks.role = 'MANAGER'
    show()
    expect(screen.queryByRole('link', { name: 'Editar ideia' })).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Visão geral' }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Saving' })).toHaveFocus()
    expect(screen.getByRole('tabpanel', { name: 'Saving' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar valores' })).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Saving' }), { key: 'End' })
    expect(screen.getByRole('tab', { name: 'Histórico' })).toHaveFocus()
    await waitFor(() => expect(mocks.getIdeaEvidence).toHaveBeenCalled())
  })

  it('discards stale evidence when navigating between ideas and releases its object URLs', async () => {
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends URL { static revokeObjectURL = revoke })
    let resolveFirst!: (evidence: IdeaEvidence) => void
    mocks.getIdeaEvidence.mockImplementationOnce(() => new Promise<IdeaEvidence>((resolve) => { resolveFirst = resolve }))
    mocks.data.ideas.push({ ...idea, id: 'i2', title: 'Outra oportunidade' })
    show('evidence')
    fireEvent.click(screen.getByRole('button', { name: 'Outra ideia' }))
    await waitFor(() => expect(screen.getAllByText('Evidência ainda não adicionada')).toHaveLength(2))
    resolveFirst({ before: { id: 'photo', ideaId: 'i1', kind: 'before', fileName: 'old.png', previewUrl: 'blob:old-idea', storagePath: 'old', mimeType: 'image/png', sizeBytes: 100, createdAt: '2026-01-01' } })
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:old-idea'))
    expect(screen.queryByText('old.png')).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  })
})
