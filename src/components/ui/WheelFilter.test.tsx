import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { WheelFilter } from './WheelFilter'

const options = [
  { value: 'Todos', label: 'Todos' },
  { value: 'Package', label: 'Package' },
  { value: 'Parts', label: 'Parts' },
] as const

function Example() {
  const [value, setValue] = useState<(typeof options)[number]['value']>('Todos')
  return <WheelFilter label="Tipo" value={value} options={options} onChange={setValue}/>
}

describe('WheelFilter', () => {
  it('gira por clique e aceita as setas do teclado', () => {
    render(<Example/>)
    const control = screen.getByRole('button', { name: 'Tipo Todos' })

    fireEvent.click(control)
    expect(screen.getByRole('button', { name: 'Tipo Package' })).toBeInTheDocument()

    fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowLeft' })
    expect(screen.getByRole('button', { name: 'Tipo Todos' })).toBeInTheDocument()
  })
})
