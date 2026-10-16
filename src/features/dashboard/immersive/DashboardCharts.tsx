import { useMemo } from 'react'
import { EChart } from './EChart'
import { comparisonOptions, monthlyOptions, type ComparisonField, type ComparisonRow } from './chartOptions'
import type { selectDashboard } from './model'

export function MonthlyChart({ rows, description, editing }: { rows: ReturnType<typeof selectDashboard>['series']; description: string; editing: boolean }) {
  const option = useMemo(() => monthlyOptions(rows ?? [], description, editing), [rows, description, editing])
  if (!rows) return <div className="immersive-empty">Sem detalhamento mensal disponível</div>
  if (!rows.length) return <div className="immersive-empty">Nenhum mês decorrido no ano selecionado.</div>
  return <EChart option={option} description={description} interactive={!editing}/>
}

export function ComparisonChart({ rows, fields, description, editing, onPick, percentage = false, counts = false }: {
  rows: ComparisonRow[]; fields: ComparisonField[]; description: string; editing: boolean
  onPick?: (id: string) => void; percentage?: boolean; counts?: boolean
}) {
  const option = useMemo(() => comparisonOptions(rows.slice(0, 10), fields, description, editing, percentage ? 'percent' : counts ? 'count' : 'money', Boolean(onPick)), [rows, fields, description, editing, percentage, counts, onPick])
  if (!rows.length) return <div className="immersive-empty">Nenhum resultado para esta seleção.</div>
  return <EChart option={option} description={description} interactive={!editing} onPick={onPick}/>
}
