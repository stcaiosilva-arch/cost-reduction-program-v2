import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppSnapshot, Idea, Profile } from '../../types/domain'
import MyContributionPage from './MyContributionPage'

const fixtures = vi.hoisted(() => ({ profile: null as Profile | null, data: null as AppSnapshot | null }))
vi.mock('../../app/providers/AuthProvider', () => ({ useAuth: () => ({ profile: fixtures.profile }) }))
vi.mock('../../app/providers/DataProvider', () => ({ useAppData: () => ({ data: fixtures.data, loading: false, error: null, reload: vi.fn() }) }))

afterEach(cleanup)

describe('Minha contribuição', () => {
  it('mostra somente ideias da pessoa e filtra por etapa', () => {
    fixtures.profile = { id: 'p1', name: 'Ana Silva', role: 'SQUAD_MEMBER', squadId: 's1', active: true } as Profile
    const base = { squadId: 's1', createdAt: '2026-05-01', history: [], approvedSaving: 0, mbiId: 'MBI-1' } as unknown as Idea
    fixtures.data = { squads: [{ id: 's1', name: 'Squad Um', members: [{ id: 'm1', name: 'Ana Silva', profileId: 'p1', active: true }, { id: 'm2', name: 'Bruno', profileId: 'p2', active: true }] }], ideas: [
      { ...base, id: 'i1', title: 'Melhoria da Ana', owner: 'Ana Silva', ownerProfileId: 'p1', status: 'Aprovadas (LI4)', approvedSaving: 3000 },
      { ...base, id: 'i2', title: 'Melhoria do Bruno', owner: 'Bruno', ownerProfileId: 'p2', status: 'Brainstorm (LI1)' },
    ], actions: [] } as unknown as AppSnapshot

    render(<MemoryRouter><MyContributionPage /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Minha contribuição' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Melhoria da Ana/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Melhoria do Bruno/ })).not.toBeInTheDocument()
    expect(screen.getByText('50% das ideias')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Filtrar etapa'), { target: { value: 'Brainstorm (LI1)' } })
    expect(screen.queryByRole('link', { name: /Melhoria da Ana/ })).not.toBeInTheDocument()
  })
})
