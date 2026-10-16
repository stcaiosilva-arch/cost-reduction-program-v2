import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IdeasPage } from './IdeasPages'
import { IdeaFormPage } from './IdeaFormPage'

const mocks = vi.hoisted(() => ({
  createIdea: vi.fn(), updateIdea: vi.fn(), getIdeaEvidence: vi.fn(), saveIdeaEvidence: vi.fn(), toastError: vi.fn(),
  data: { ideas: [] as Array<Record<string, unknown>>, squads: [{ id: 'squad-1', name: 'Squad Alpha', members: [{ id: 'member-1', name: 'Ana Silva', active: true }, { id: 'member-2', name: 'Pessoa inativa', active: false }] }] },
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
    expect(screen.getByLabelText('Classificação da ideia')).toHaveValue('Brainstorm (LI1)')
    expect(screen.getByRole('option', { name: 'Implementadas (LI5)' })).toBeInTheDocument()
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
    mocks.data.ideas = [{ id:'idea-1',mbiId:'MBI-1-2026-0001',title:'Ideia existente',description:'Descrição',category:'Processo',type:'Process',status:'Brainstorm (LI1)',squadId:'squad-1',department:'Produção',owner:'Ana',creator:'Admin',expectedSaving:1000,approvedSaving:0,forecastSaving:0,actualSaving:600,createdAt:'2026-01-01',plannedImplementation:'2026-12-15',validation:'',priority:'Média',risk:'Médio',tags:[],comments:0,attachments:0,history:[] }]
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

describe('IdeaFormPage guided experience', () => {
  it('prevents skipping required fields and keeps input focus while the error is corrected', () => {
    render(<MemoryRouter><IdeaFormPage/></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /Evidências e revisão/ }))
    const title = screen.getByLabelText(/Título da ideia/)
    expect(title).toHaveFocus()
    expect(title).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(title, { target: { value: 'Uma nova melhoria' } })
    expect(title).toHaveFocus()
    fireEvent.change(screen.getByLabelText('Descrição *'), { target: { value: 'Reduzir desperdícios.' } })
    fireEvent.click(screen.getByRole('button', { name: /Evidências e revisão/ }))
    expect(screen.getByLabelText(/Responsável/)).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent('Preencha o squad e o responsável.')
    expect(mocks.createIdea).not.toHaveBeenCalled()
  })

  it('suggests active squad members and applies the optional calculator only on request', async () => {
    mocks.createIdea.mockResolvedValue({ id: 'idea-created' })
    render(<MemoryRouter><IdeaFormPage/></MemoryRouter>)
    fireEvent.change(screen.getByLabelText(/Título da ideia/), { target: { value: 'Reduzir custo de componentes' } })
    fireEvent.change(screen.getByLabelText('Descrição *'), { target: { value: 'Trocar o componente com validação técnica.' } })
    fireEvent.click(screen.getByRole('radio', { name: /Peças/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.queryByRole('button', { name: /Pessoa inativa/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ana Silva/ }))
    expect(screen.getByLabelText(/Responsável/)).toHaveValue('Ana Silva')
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.click(screen.getByRole('button', { name: /Precisa de ajuda para estimar/ }))
    expect(screen.getByRole('button', { name: 'Usar estimativa' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Economia por unidade (R$)'), { target: { value: '2.35' } })
    fireEvent.change(screen.getByLabelText('Volume anual (unidades)'), { target: { value: '12345' } })
    expect(screen.getByLabelText('Saving anual estimado (R$)')).toHaveValue(0)
    fireEvent.click(screen.getByRole('button', { name: 'Usar estimativa' }))
    expect(screen.getByLabelText('Saving anual estimado (R$)')).toHaveValue(29010.75)
    fireEvent.change(screen.getByLabelText('Saving anual estimado (R$)'), { target: { value: '-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Informe um saving válido')
    fireEvent.click(screen.getByRole('button', { name: 'Usar estimativa' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar oportunidade' }))
    expect(screen.getByLabelText(/Título da ideia/)).toHaveValue('Reduzir custo de componentes')
    fireEvent.click(screen.getByRole('button', { name: /Evidências e revisão/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Criar ideia' }))
    await waitFor(() => expect(mocks.createIdea).toHaveBeenCalledWith(expect.objectContaining({ owner: 'Ana Silva', type: 'Parts', validation: 'Validação via EO Approval', expectedSaving: 29010.75 })))
  })

  it('preserves the actual saving when editing without saving permission', async () => {
    mocks.profile.role = 'SQUAD_MEMBER'
    mocks.data.ideas = [{ id: 'idea-1', title: 'Ideia existente', description: 'Descrição', category: 'Processo', type: 'Process', status: 'Brainstorm (LI1)', squadId: 'squad-1', department: 'Produção', owner: 'Ana', creator: 'Admin', expectedSaving: 1000, approvedSaving: 0, forecastSaving: 0, actualSaving: 600, createdAt: '2026-01-01', plannedImplementation: '2026-12-15', validation: '', priority: 'Média', risk: 'Médio', tags: [], comments: 0, attachments: 0, history: [] }]
    mocks.getIdeaEvidence.mockResolvedValue({})
    mocks.updateIdea.mockResolvedValue({ id: 'idea-1' })
    render(<MemoryRouter initialEntries={['/ideas/idea-1/edit']}><Routes><Route path="/ideas/:ideaId/edit" element={<IdeaFormPage/>}/></Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /Saving anual/ }))
    expect(screen.queryByLabelText('Saving real (R$)')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Saving anual estimado (R$)'), { target: { value: '1500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(mocks.updateIdea).toHaveBeenCalledWith('idea-1', expect.objectContaining({ expectedSaving: 1500, actualSaving: 600 })))
  })
})

describe('IdeasPage funnel', () => {
  it('exibe somente as cinco subdivisões canônicas LI1 a LI5', () => {
    render(<MemoryRouter><IdeasPage/></MemoryRouter>)

    expect(screen.getByRole('tab', { name: /Brainstorm \(LI1\)/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Registrada \(LI2\)/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Com Saving Estimado \(LI3\)/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Aprovadas \(LI4\)/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Implementadas \(LI5\)/ })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Rejeitadas/ })).not.toBeInTheDocument()
  })
})
