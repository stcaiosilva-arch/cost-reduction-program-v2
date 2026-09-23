import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IdeaFormPage } from './IdeasPages'

const mocks = vi.hoisted(() => ({
  createIdea: vi.fn(), updateIdea: vi.fn(), getIdeaEvidence: vi.fn(), saveIdeaEvidence: vi.fn(), toastError: vi.fn(),
  data: { ideas: [] as Array<Record<string, unknown>>, squads: [{ id: 'squad-1', name: 'Squad Alpha' }] },
  profile: { id: 'profile-demo', squadId: 'squad-1', role: 'ADMIN' },
}))

vi.mock('../../app/providers/DataProvider', () => ({
  useAppData: () => ({
    data: mocks.data, loading: false,
    createIdea: mocks.createIdea, updateIdea: mocks.updateIdea, getIdeaEvidence: mocks.getIdeaEvidence, saveIdeaEvidence: mocks.saveIdeaEvidence,
  }),
}))
vi.mock('../../app/providers/AuthProvider', () => ({ useAuth: () => ({ profile: mocks.profile }) }))
vi.mock('react-hot-toast', () => ({ default: { error: mocks.toastError, success: vi.fn() } }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  mocks.data.ideas = []
  mocks.profile.role = 'ADMIN'
})

describe('IdeaFormPage wizard', () => {
  it('valida cada etapa e cria a ideia com o campo Depois bloqueado', async () => {
    mocks.createIdea.mockResolvedValue({ id: 'idea-created' })
    mocks.saveIdeaEvidence.mockResolvedValue({})
    render(<MemoryRouter initialEntries={['/ideas/new']}><Routes><Route path="/ideas/new" element={<IdeaFormPage/>}/><Route path="/ideas/:ideaId" element={<div>Detalhe criado</div>}/></Routes></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))
    expect(mocks.toastError).toHaveBeenCalledWith('Preencha o título e a descrição da ideia.')
    fireEvent.change(screen.getByLabelText(/Título da ideia/i), { target: { value: 'Reduzir embalagem' } })
    fireEvent.change(screen.getByLabelText(/Descrição/i), { target: { value: 'Eliminar material desnecessário.' } })
    expect(screen.getByText(/MBI pendente — vincule assim que possível/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))

    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Implementação planejada/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Prioridade')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Risco')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Responsável/i), { target: { value: 'Ana Silva' } })
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))
    expect(screen.getByRole('heading', { name: 'Saving anual' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Saving anual estimado/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Saving real/i)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))

    expect(screen.getByText('Disponível após criar a ideia')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Criar ideia/i }))

    await waitFor(() => expect(mocks.createIdea).toHaveBeenCalledTimes(1))
    expect(mocks.saveIdeaEvidence).not.toHaveBeenCalled()
    expect(await screen.findByText('Detalhe criado')).toBeInTheDocument()
  })

  it('monta e envia o MBI a partir de mês, ano e número', async () => {
    mocks.createIdea.mockResolvedValue({ id: 'idea-created' })
    render(<MemoryRouter initialEntries={['/ideas/new']}><Routes><Route path="/ideas/new" element={<IdeaFormPage/>}/><Route path="/ideas/:ideaId" element={<div>Detalhe criado</div>}/></Routes></MemoryRouter>)

    fireEvent.change(screen.getByLabelText(/Título da ideia/i), { target: { value: 'Reduzir embalagem' } })
    fireEvent.change(screen.getByLabelText(/Descrição/i), { target: { value: 'Eliminar material desnecessário.' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Vincular MBI existente/i }))
    fireEvent.change(screen.getByLabelText(/Mês do MBI/i), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText(/Ano do MBI/i), { target: { value: '2026' } })
    fireEvent.change(screen.getByLabelText(/Número do MBI/i), { target: { value: '73' } })
    expect(screen.getByText('MBI-9-2026-0073')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))
    fireEvent.change(screen.getByLabelText(/Responsável/i), { target: { value: 'Ana Silva' } })
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))
    fireEvent.click(screen.getByRole('button', { name: /Criar ideia/i }))

    await waitFor(() => expect(mocks.createIdea).toHaveBeenCalledWith(expect.objectContaining({ mbiId: 'MBI-9-2026-0073' })))
  })

  it('permite que um manager informe o Saving real ao editar', async () => {
    mocks.data.ideas = [{ id:'idea-1',mbiId:'MBI-1-2026-0001',title:'Ideia existente',description:'Descrição',category:'Processo',type:'Process',status:'Draft',squadId:'squad-1',department:'Produção',owner:'Ana',creator:'Admin',expectedSaving:1000,approvedSaving:0,forecastSaving:0,actualSaving:600,createdAt:'2026-01-01',plannedImplementation:'2026-12-15',validation:'',priority:'Média',risk:'Médio',tags:[],comments:0,attachments:0,history:[] }]
    mocks.getIdeaEvidence.mockResolvedValue({})
    render(<MemoryRouter initialEntries={['/ideas/idea-1/edit']}><Routes><Route path="/ideas/:ideaId/edit" element={<IdeaFormPage/>}/></Routes></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }))

    expect(screen.getByLabelText(/Saving anual estimado/i)).toHaveValue(1000)
    expect(screen.getByLabelText(/Saving real/i)).toHaveValue(600)
    expect(screen.queryByLabelText(/Approved Saving/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Forecast Saving/i)).not.toBeInTheDocument()
  })
})
