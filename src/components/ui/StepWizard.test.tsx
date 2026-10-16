import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StepWizard } from './StepWizard'

describe('StepWizard', () => {
  afterEach(cleanup)
  it('traps and restores focus, toggles fullscreen and exposes the current step', () => {
    const trigger = document.createElement('button'); document.body.append(trigger); trigger.focus()
    const onClose = vi.fn()
    const { unmount } = render(<StepWizard title="Teste" steps={[{label:'Um'},{label:'Dois'}]} step={0} onBack={onClose} onNext={vi.fn()} onClose={onClose}><input aria-label="Campo"/></StepWizard>)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button',{name:/abrir em tela cheia/i})).toHaveAttribute('aria-pressed','false')
    fireEvent.click(screen.getByRole('button',{name:/abrir em tela cheia/i}))
    expect(screen.getByRole('dialog')).toHaveClass('fullscreen')
    expect(screen.getByText('Um').closest('button')).toHaveAttribute('aria-current','step')
    fireEvent.keyDown(document,{key:'Escape'})
    expect(onClose).toHaveBeenCalled()
    unmount(); expect(trigger).toHaveFocus(); trigger.remove()
  })

  it('focuses a newly displayed error and prevents closing while busy', () => {
    const onClose=vi.fn()
    const {rerender}=render(<StepWizard title="Teste" steps={[{label:'Um'}]} step={0} onBack={onClose} onNext={vi.fn()} onClose={onClose}><span>Conteúdo</span></StepWizard>)
    rerender(<StepWizard title="Teste" steps={[{label:'Um'}]} step={0} onBack={onClose} onNext={vi.fn()} onClose={onClose} error="Corrija o campo"><span>Conteúdo</span></StepWizard>)
    expect(screen.getByRole('alert')).toHaveFocus()
    rerender(<StepWizard title="Teste" steps={[{label:'Um'}]} step={0} onBack={onClose} onNext={vi.fn()} onClose={onClose} busy><span>Conteúdo</span></StepWizard>)
    fireEvent.keyDown(document,{key:'Escape'})
    expect(onClose).not.toHaveBeenCalled()
  })

  it('moves focus to the first field when the step changes', async () => {
    const props={title:'Teste',steps:[{label:'Um'},{label:'Dois'}],onBack:vi.fn(),onNext:vi.fn(),onClose:vi.fn()}
    const {rerender}=render(<StepWizard {...props} step={0}><input aria-label="Primeiro"/></StepWizard>)
    await new Promise(requestAnimationFrame); expect(screen.getByLabelText('Primeiro')).toHaveFocus()
    rerender(<StepWizard {...props} step={1}><input aria-label="Segundo"/></StepWizard>)
    await new Promise(requestAnimationFrame); expect(screen.getByLabelText('Segundo')).toHaveFocus()
  })
})
