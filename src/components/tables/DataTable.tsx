import type { ReactNode } from 'react'

export interface Column<T> { key: string; header: string; className?: string; render: (row: T) => ReactNode }
export function DataTable<T extends { id: string }>({ columns, rows, onRowClick, empty, label = 'Tabela de dados' }: { columns: Column<T>[]; rows: T[]; onRowClick?: (row: T) => void; empty?: ReactNode; label?: string }) {
  if (!rows.length && empty) return <div className="table-empty">{empty}</div>
  return <div className="table-wrap" role="region" aria-label={label} tabIndex={0}><table className="data-table"><thead><tr>{columns.map((column) => <th scope="col" key={column.key} className={column.className}>{column.header}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id} tabIndex={onRowClick ? 0 : undefined} onClick={() => onRowClick?.(row)} onKeyDown={(event) => { if (onRowClick && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onRowClick(row) } }} className={onRowClick ? 'clickable' : ''}>{columns.map((column) => <td key={column.key} className={column.className}>{column.render(row)}</td>)}</tr>)}</tbody></table></div>
}
