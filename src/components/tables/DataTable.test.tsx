import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DataTable, type Column } from './DataTable'

interface Row { id: string; name: string }
const columns: Column<Row>[] = [{ key: 'name', header: 'Nome', render: (row) => row.name }]

describe('DataTable', () => {
  it('renderiza linhas e permite abertura por teclado', () => {
    const onRowClick = vi.fn()
    render(<DataTable columns={columns} rows={[{ id: '1', name: 'Ideia teste' }]} onRowClick={onRowClick}/>)
    fireEvent.keyDown(screen.getByText('Ideia teste').closest('tr')!, { key: 'Enter' })
    expect(onRowClick).toHaveBeenCalledWith({ id: '1', name: 'Ideia teste' })
  })

  it('renderiza o estado vazio fornecido', () => {
    render(<DataTable columns={columns} rows={[]} empty={<span>Nenhuma ideia</span>}/>)
    expect(screen.getByText('Nenhuma ideia')).toBeInTheDocument()
  })
})
