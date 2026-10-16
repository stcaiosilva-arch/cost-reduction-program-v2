import type { IdeaType } from '../../../types/domain'
import type { selectDashboard } from './model'

export type HighchartsScope = { level: 'squads' } | { level: 'types'; squadId: string } | { level: 'ideas'; squadId: string; ideaType: IdeaType }
export interface HighchartsRow {
  id: string
  name: string
  actual: number
  forecast: number
  next?: HighchartsScope
  ideaId?: string
}
export type DashboardModel = ReturnType<typeof selectDashboard>
export type HighchartsViewId = 'monthly' | 'squads'
export type HighchartsAnalysisMode = 'monthly' | 'cumulative'
export interface HighchartsMonthlyPoint {
  month: string
  planned: number
  actual: number | null
  achievement: number | null
}

export function selectHighchartsMonthly(model: DashboardModel, mode: HighchartsAnalysisMode, now = new Date()): HighchartsMonthlyPoint[] | null {
  const source = mode === 'monthly' ? model.series : model.cumulative
  if (!source) return null
  const elapsed = model.year < now.getFullYear() ? 12 : model.year > now.getFullYear() ? 0 : now.getMonth() + 1
  return source.map((row, index) => {
    const actual = index < elapsed ? row.actual : null
    return { month: row.month, planned: row.target, actual, achievement: actual === null || row.target <= 0 ? null : Number((actual / row.target * 100).toPrecision(12)) }
  })
}

/** Uses the same financial rows as the existing dashboard, including its annual fallback. */
export function selectHighchartsView(model: DashboardModel, requestedScope: HighchartsScope) {
  const squad = requestedScope.level === 'squads' ? undefined : model.squads.find(row => row.id === requestedScope.squadId)
  const scope: HighchartsScope = !squad ? { level: 'squads' } : requestedScope
  const squadIdeas = squad ? model.ideaRows.filter(row => row.idea.squadId === squad.id) : []
  let rows: HighchartsRow[]
  if (scope.level === 'squads') {
    rows = model.squads.map(row => ({ id: row.id, name: row.name, actual: row.actual, forecast: row.forecast, next: { level: 'types', squadId: row.id } }))
  } else if (scope.level === 'types') {
    rows = (['Package', 'Parts', 'Process'] as const).flatMap(type => {
      const ideas = squadIdeas.filter(row => row.idea.type === type)
      return ideas.length ? [{ id: type, name: type, actual: ideas.reduce((sum, row) => sum + row.actual, 0), forecast: ideas.reduce((sum, row) => sum + row.forecast, 0), next: { level: 'ideas' as const, squadId: scope.squadId, ideaType: type } }] : []
    })
  } else {
    rows = squadIdeas.filter(row => row.idea.type === scope.ideaType).map(row => ({ id: row.id, name: `${row.idea.mbiId ? `${row.idea.mbiId} · ` : ''}${row.name}`, actual: row.actual, forecast: row.forecast, ideaId: row.id }))
  }
  return {
    rows, scope, squad,
    title: scope.level === 'squads' ? 'Saving por squad' : scope.level === 'types' ? `${squad!.name} · Saving por tipo` : `${squad!.name} · ${scope.ideaType} · Ideias`,
    categoryLabel: scope.level === 'squads' ? 'Squad' : scope.level === 'types' ? 'Tipo' : 'Ideia',
    annual: model.ideaRows.some(row => row.annual),
  }
}
