import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Idea } from '../../types/domain'
import { IdeaLabDetail } from './IdeaLabDetail'

const idea: Idea = {
  id: 'idea-1', title: 'Reduzir embalagem', description: 'Reutilizar materiais.', type: 'Package',
  status: 'Com Saving Estimado (LI3)', squadId: 'squad-1', department: 'Logística', owner: 'Ana',
  creator: 'Carlos', expectedSaving: 100000, approvedSaving: 80000, forecastSaving: 70000, actualSaving: 40000,
  createdAt: '2026-01-01', plannedImplementation: '2026-10-01', validation: '', priority: 'Alta', risk: 'Baixo',
  category: 'Materiais', tags: [], comments: 0, attachments: 0,
  history: [{ id: 'h1', status: 'Brainstorm (LI1)', date: '2026-01-01', author: 'Carlos', note: 'Ideia criada.' }],
}

afterEach(cleanup)

describe('IdeaLabDetail', () => {
  it('traps and restores focus, locks scrolling and supports Escape', () => {
    const trigger = document.createElement('button')
    document.body.append(trigger)
    trigger.focus()
    const onClose = vi.fn()
    const { unmount } = render(<MemoryRouter><IdeaLabDetail idea={idea} onClose={onClose}/></MemoryRouter>)
    const close = screen.getByRole('button', { name: 'Fechar detalhes da ideia' })
    expect(close).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')
    expect(trigger.inert).toBe(true)
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    expect(screen.getByRole('link', { name: 'Abrir cadastro' })).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(close, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
    unmount()
    expect(document.body.style.overflow).toBe('')
    expect(trigger).toHaveFocus()
    expect(trigger.inert).toBeFalsy()
    trigger.remove()
  })

  it('switches tabs with keyboard and shows actual saved values and history', () => {
    render(<MemoryRouter><IdeaLabDetail idea={idea} onClose={() => {}}/></MemoryRouter>)
    const overview = screen.getByRole('tab', { name: 'Visão geral' })
    fireEvent.keyDown(overview, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Saving' })).toHaveFocus()
    const savingPanel = screen.getByRole('tabpanel', { name: 'Saving' })
    expect(within(savingPanel).getByText('50%')).toBeInTheDocument()
    expect(within(savingPanel).getByText('R$ 40.000,00')).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Saving' }), { key: 'End' })
    expect(screen.getByRole('tabpanel', { name: 'Histórico' })).toHaveTextContent('Ideia criada.')
    expect(screen.getByRole('link', { name: 'Abrir cadastro' })).toHaveAttribute('href', '/ideas/idea-1')
  })

  it('avoids inferring completed stages or a saving ratio without an approved base', () => {
    render(<MemoryRouter><IdeaLabDetail idea={{ ...idea, status: 'Cancelada' as Idea['status'], approvedSaving: 0 }} onClose={() => {}}/></MemoryRouter>)
    expect(screen.getByText('Sem etapa ativa')).toBeInTheDocument()
    expect(document.querySelector('[aria-current="step"]')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Saving' }))
    expect(screen.getByText('Sem base aprovada')).toBeInTheDocument()
  })
})
