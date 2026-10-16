import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SquadDirectory } from './SquadDirectory'
import type { Squad, SquadMember } from '../../types/domain'

const member = (overrides: Partial<SquadMember>): SquadMember => ({
  id: 'member-1',
  name: 'Ana Silva',
  department: 'Engenharia',
  role: 'Membro',
  active: true,
  joinedAt: '2026-02-01',
  ...overrides,
})

const createSquad = (overrides: Partial<Squad>): Squad => ({
  id: 'alpha',
  name: 'Squad Alpha',
  leader: 'Ana Silva',
  members: [],
  departments: ['Engenharia'],
  target: 100,
  saving: 70,
  ideasCount: 4,
  approvedCount: 2,
  implementedCount: 1,
  meetingsCount: 3,
  openActions: 2,
  performance: 70,
  ...overrides,
})

const squads = [
  createSquad({
    members: [
      member({ id: 'ana-alpha', profileId: 'profile-ana', role: 'Líder' }),
      member({ id: 'inactive', name: 'Pessoa Inativa', active: false }),
    ],
  }),
  createSquad({
    id: 'beta',
    name: 'Squad Beta',
    departments: ['Produção'],
    members: [
      member({ id: 'ana-beta', profileId: 'profile-ana', department: 'Produção', joinedAt: '2026-01-01' }),
      member({ id: 'bruno', name: 'Bruno Ávila', department: 'Produção', role: 'Especialista' }),
    ],
  }),
]

afterEach(cleanup)

describe('SquadDirectory', () => {
  it('mostra apenas integrantes ativos nos cards e abre o Squad selecionado', () => {
    const onSelectSquad = vi.fn()
    render(<SquadDirectory squads={squads} onSelectSquad={onSelectSquad} />)

    expect(screen.getByText('2 Squads ativos e as 2 pessoas', { exact: false })).toBeInTheDocument()
    expect(screen.queryByText('Pessoa Inativa')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Squad Beta' }))
    expect(onSelectSquad).toHaveBeenCalledWith(squads[1])
  })

  it('alterna as visões por teclado e deduplica uma pessoa vinculada a mais de um Squad', () => {
    render(<SquadDirectory squads={squads} onSelectSquad={vi.fn()} />)
    const squadsTab = screen.getByRole('tab', { name: 'Squads' })

    fireEvent.keyDown(squadsTab, { key: 'ArrowRight' })

    expect(screen.getByRole('tab', { name: 'Pessoas' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByText('Ana Silva')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Squad Alpha' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Squad Beta' })).toHaveLength(2)
  })

  it('busca sem diferenciar acentos, função ou departamento', () => {
    render(<SquadDirectory squads={squads} onSelectSquad={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Pessoas' }))
    const search = screen.getByRole('searchbox', { name: 'Buscar pessoas' })

    fireEvent.change(search, { target: { value: 'avila' } })
    expect(screen.getByText('Bruno Ávila')).toBeInTheDocument()
    expect(screen.queryByText('Ana Silva')).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'engenharia' } })
    expect(screen.getByText('Ana Silva')).toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'sem resultado' } })
    expect(screen.getByText('Nenhuma pessoa encontrada')).toBeInTheDocument()
  })

  it('filtra por múltiplos Squads com semântica OR e permite limpar', () => {
    render(<SquadDirectory squads={squads} onSelectSquad={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Pessoas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Squads' }))

    fireEvent.click(screen.getByRole('checkbox', { name: /Squad Alpha/ }))
    expect(screen.getByText('Ana Silva')).toBeInTheDocument()
    expect(screen.queryByText('Bruno Ávila')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: /Squad Beta/ }))
    expect(screen.getByText('Ana Silva')).toBeInTheDocument()
    expect(screen.getByText('Bruno Ávila')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }))
    expect(screen.getByText('2 de 2 pessoas')).toBeInTheDocument()
  })

  it('fecha o filtro com Escape e mostra estados vazios adequados', () => {
    const { rerender } = render(<SquadDirectory squads={squads} onSelectSquad={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Pessoas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Squads' }))
    expect(screen.getByRole('dialog', { name: 'Filtrar pessoas por Squad' })).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Squads' }))
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    rerender(<SquadDirectory squads={[]} onSelectSquad={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Squads' }))
    expect(screen.getByText('Nenhum Squad ativo encontrado.')).toBeInTheDocument()
  })
})
