import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IdeaPhotoUpload } from './IdeaPhotoUpload'
import { IDEA_PHOTO_MAX_BYTES, validateIdeaPhoto } from './ideaPhoto'

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn() } }))

beforeEach(() => {
  vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('IdeaPhotoUpload', () => {
  it('aceita JPG, PNG e WebP de até 10 MB', () => {
    expect(validateIdeaPhoto(new File(['photo'], 'antes.jpg', { type: 'image/jpeg' }))).toBeNull()
    expect(validateIdeaPhoto(new File(['photo'], 'antes.gif', { type: 'image/gif' }))).toContain('JPG')
    const oversized = new File([new Uint8Array(IDEA_PHOTO_MAX_BYTES + 1)], 'antes.png', { type: 'image/png' })
    expect(validateIdeaPhoto(oversized)).toContain('10 MB')
  })

  it('seleciona e apresenta a prévia de uma imagem válida', () => {
    const onChange = vi.fn()
    const { container, rerender } = render(<IdeaPhotoUpload label="Antes" description="Situação atual" value={undefined} onChange={onChange}/>)
    const file = new File(['photo'], 'linha-atual.webp', { type: 'image/webp' })
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } })
    expect(onChange).toHaveBeenCalledWith(file)
    rerender(<IdeaPhotoUpload label="Antes" description="Situação atual" value={file} onChange={onChange}/>)
    expect(screen.getByRole('img', { name: 'Pré-visualização da foto antes' })).toHaveAttribute('src', 'blob:preview')
    expect(screen.getByText('linha-atual.webp')).toBeInTheDocument()
  })

  it('mantém o campo Depois bloqueado durante a criação', () => {
    const onChange = vi.fn()
    const { container } = render(<IdeaPhotoUpload label="Depois" description="Resultado" value={undefined} disabled onChange={onChange}/>)
    expect(screen.getByText('Disponível após criar a ideia')).toBeInTheDocument()
    expect(container.querySelector('input[type="file"]')).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Disponível após criar a ideia/i }))
    expect(onChange).not.toHaveBeenCalled()
  })
})
