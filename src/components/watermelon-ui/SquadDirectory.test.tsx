import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SquadDirectory } from './SquadDirectory'
import type { Squad } from '../../types/domain'

const createSquad = (overrides: Partial<Squad>): Squad => ({
  id: 'squad-1',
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
  createSquad({ id: 'alpha', name: 'Squad Alpha', departments: ['Engenharia', 'Produção'] }),
  createSquad({ id: 'beta', name: 'Squad Beta', departments: ['Produção'], performance: 40 }),
]

afterEach(cleanup)

describe('SquadDirectory', () => {
  it('filtra Squads e contabiliza participação em múltiplos departamentos', () => {
    render(<SquadDirectory squads={squads} onSelectSquad={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Engenharia: 1 Squad' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Produção: 2 Squads' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Engenharia: 1 Squad' }))

    expect(screen.getByText('Squad Alpha')).toBeInTheDocument()
    expect(screen.queryByText('Squad Beta')).not.toBeInTheDocument()
  })

  it('entrega o Squad selecionado ao clicar na linha', () => {
    const onSelectSquad = vi.fn()
    render(<SquadDirectory squads={squads} onSelectSquad={onSelectSquad} />)

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Squad Beta' }))

    expect(onSelectSquad).toHaveBeenCalledWith(squads[1])
  })

  it('mostra o estado vazio quando não há Squads', () => {
    render(<SquadDirectory squads={[]} onSelectSquad={vi.fn()} />)

    expect(screen.getByText('Nenhum Squad encontrado')).toBeInTheDocument()
  })
})
