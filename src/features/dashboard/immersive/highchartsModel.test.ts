import { describe, expect, it } from 'vitest'
import { mockSnapshot } from '../../../mocks/data'
import { emptyFilters, selectDashboard } from './model'
import { selectHighchartsMonthly, selectHighchartsView } from './highchartsModel'
import { emptyMceState } from '../../../types/mce'

function fixture() {
  const data = structuredClone(mockSnapshot)
  data.year = 2026
  data.mce = undefined
  data.squads = data.squads.slice(0, 2)
  data.ideas = data.ideas.slice(0, 3).map((idea, index) => ({ ...idea, id: `i${index}`, squadId: data.squads[index === 2 ? 1 : 0].id, type: (['Package', 'Parts', 'Process'] as const)[index], actualSaving: (index + 1) * 100, forecastSaving: (index + 1) * 100 + 50 }))
  return data
}

describe('Highcharts exploration data', () => {
  it('reconciles squad totals with the same annual financial rows as the existing charts', () => {
    const model = selectDashboard(fixture(), emptyFilters(), new Date(2026, 9, 15))
    const view = selectHighchartsView(model, { level: 'squads' })
    expect(view.annual).toBe(true)
    expect(view.rows.reduce((sum, row) => sum + row.actual, 0)).toBe(600)
    expect(view.rows.reduce((sum, row) => sum + row.forecast, 0)).toBe(750)
    expect(view.rows.map(row => row.actual)).toEqual(model.squads.map(row => row.actual))
  })

  it('drills through squad, idea type and individual ideas without losing or duplicating values', () => {
    const data = fixture()
    const model = selectDashboard(data, emptyFilters(), new Date(2026, 9, 15))
    const root = selectHighchartsView(model, { level: 'squads' })
    const squad = root.rows.find(row => row.id === data.squads[0].id)!
    const types = selectHighchartsView(model, squad.next!)
    expect(types.rows.map(row => row.name)).toEqual(['Package', 'Parts'])
    expect(types.rows.reduce((sum, row) => sum + row.actual, 0)).toBe(squad.actual)
    expect(types.rows.reduce((sum, row) => sum + row.forecast, 0)).toBe(squad.forecast)
    const ideas = selectHighchartsView(model, types.rows[0].next!)
    expect(ideas.rows[0]).toMatchObject({ ideaId: 'i0', actual: 100, forecast: 150 })
  })

  it('honors the shared filters and recovers a drill scope removed by those filters', () => {
    const data = fixture()
    const model = selectDashboard(data, { ...emptyFilters(), squads: [data.squads[1].id] }, new Date(2026, 9, 15))
    const view = selectHighchartsView(model, { level: 'types', squadId: data.squads[0].id })
    expect(view.scope.level).toBe('squads')
    expect(view.rows).toHaveLength(1)
    expect(view.rows[0]).toMatchObject({ id: data.squads[1].id, actual: 300, forecast: 350 })
  })

  it('preserves the no-results state instead of inserting demo chart data', () => {
    const model = selectDashboard(fixture(), { ...emptyFilters(), departments: ['missing'] })
    expect(selectHighchartsView(model, { level: 'squads' }).rows).toEqual([])
  })
})

describe('Highcharts monthly achievement', () => {
  const now = new Date(2026, 1, 15)
  function monthlyFixture() {
    const data = fixture()
    data.monthlySavings = data.monthlySavings.map(row => ({ ...row, actual: row.monthNumber === 1 ? 625_000 : row.monthNumber === 2 ? 1_500_000 : 9_000_000 }))
    return data
  }

  it('compares each month against the program target and sums both columns in accumulated mode', () => {
    const model = selectDashboard(monthlyFixture(), emptyFilters(), now)
    const monthly = selectHighchartsMonthly(model, 'monthly', now)!
    expect(monthly.map(row => row.achievement)).toEqual([50, 120])
    const accumulated = selectHighchartsMonthly(model, 'cumulative', now)!
    expect(accumulated[1]).toMatchObject({ planned: 2_500_000, actual: 2_125_000, achievement: 85 })
  })

  it('leaves future actuals and percentages unavailable while preserving the full-year plan', () => {
    const model = selectDashboard(monthlyFixture(), { ...emptyFilters(), period: 'year' }, now)
    for (const mode of ['monthly', 'cumulative'] as const) {
      const rows = selectHighchartsMonthly(model, mode, now)!
      expect(rows).toHaveLength(12)
      expect(rows.slice(2).every(row => row.actual === null && row.achievement === null)).toBe(true)
      expect(rows[11].planned).toBe(mode === 'monthly' ? 1_250_000 : 15_000_000)
    }
  })

  it('handles completed and future years without deriving dated amounts from annual totals', () => {
    const data = monthlyFixture()
    const past = new Date(2027, 0, 1)
    expect(selectHighchartsMonthly(selectDashboard(data, emptyFilters(), past), 'monthly', past)!.every(row => row.actual !== null)).toBe(true)
    const future = new Date(2025, 0, 1)
    expect(selectHighchartsMonthly(selectDashboard(data, emptyFilters(), future), 'monthly', future)).toEqual([])
    const full = selectHighchartsMonthly(selectDashboard(data, { ...emptyFilters(), period: 'year' }, future), 'cumulative', future)!
    expect(full.every(row => row.actual === null && row.achievement === null)).toBe(true)
    const filtered = selectDashboard(data, { ...emptyFilters(), ideas: [data.ideas[0].id] }, now)
    expect(selectHighchartsMonthly(filtered, 'monthly', now)).toBeNull()
  })

  it('combines filters, excludes draft actuals and carry-over, and retains the global target', () => {
    const data = monthlyFixture()
    data.mce = emptyMceState()
    data.mce.forecasts = data.ideas.map(idea => ({ ideaId: idea.id, month: '2026-01-01', plannedVolume: 1, savingPerUnit: 1, planned: 1, carryOver: 9_999_999, method: 'direct', basis: null }))
    data.mce.actuals = data.ideas.flatMap(idea => ['2026-01-01', '2026-02-01'].map(month => ({ ideaId: idea.id, month, actual: 625_000, savingPerUnit: 625_000, volume: null, directValue: 625_000, resolution: 'entered' as const, overrideValue: null, reason: '', notes: '' })))
    data.mce.closures = [{ month: '2026-02-01', status: 'draft', revision: 1, closedAt: null, closedBy: null, updatedAt: '' }]
    const idea = data.ideas[0]
    const model = selectDashboard(data, { ...emptyFilters(), departments: [idea.department], squads: [idea.squadId], ideas: [idea.id] }, now)
    expect(selectHighchartsMonthly(model, 'monthly', now)!.map(row => row.actual)).toEqual([625_000, 0])
    expect(selectHighchartsMonthly(model, 'cumulative', now)![1]).toMatchObject({ planned: 2_500_000, actual: 625_000, achievement: 25 })
    data.ideas = []
    expect(selectHighchartsMonthly(selectDashboard(data, emptyFilters(), now), 'monthly', now)!.every(row => row.actual === 0)).toBe(true)
  })
})
