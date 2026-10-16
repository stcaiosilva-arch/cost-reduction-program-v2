import { describe, expect, it } from 'vitest'
import { mockSnapshot } from '../../../mocks/data'
import { emptyMceState } from '../../../types/mce'
import { emptyFilters, reconcileFilters, selectDashboard } from './model'

const now = new Date(2026, 2, 15)
function fixture() {
  const data = structuredClone(mockSnapshot)
  data.year = 2026
  data.ideas = data.ideas.slice(0, 3).map((idea, index) => ({ ...idea, id: `i${index}`, squadId: index === 2 ? 's2' : 's1', department: index === 2 ? 'B' : 'A', status: index === 0 ? 'Aprovadas (LI4)' : index === 1 ? 'Implementadas (LI5)' : 'Registrada (LI2)', actualSaving: 900, forecastSaving: 1500, approvedSaving: 1200 }))
  data.squads = data.squads.slice(0, 2).map((squad, index) => ({ ...squad, id: `s${index + 1}` }))
  data.mce = emptyMceState()
  data.mce.forecasts = data.ideas.map(idea => ({ ideaId: idea.id, month: '2026-02-01', plannedVolume: 1, savingPerUnit: 100, planned: 100, carryOver: 99999, method: 'direct', basis: null }))
  data.mce.actuals = data.ideas.flatMap(idea => ['2026-02-01', '2026-03-01', '2026-06-01'].map(month => ({ ideaId: idea.id, month, actual: 50, savingPerUnit: 50, volume: null, directValue: 50, resolution: 'entered' as const, overrideValue: null, reason: '', notes: '' })))
  data.mce.closures = [{ month: '2026-03-01', status: 'draft', revision: 1, closedAt: null, closedBy: null, updatedAt: '' }]
  return data
}

describe('immersive financial selectors', () => {
  it('uses the fixed program target and dated actuals, excluding drafts and carry-over', () => {
    const model = selectDashboard(fixture(), emptyFilters(), now)
    expect(model.target).toBe(15_000_000)
    expect(model.periodTarget).toBe(3_750_000)
    expect(model.actual).toBe(150)
    expect(model.annualForecast).toBe(300)
    expect(model.achievement).toBe(150 / 15_000_000 * 100)
    expect(model.periodAchievement).toBe(150 / 3_750_000 * 100)
    expect(model.gap).toBe(15_000_000 - 150)
    expect(model.cumulative?.at(-1)?.actual).toBe(150)
    expect(model.departments.reduce((sum, row) => sum + row.actual, 0)).toBe(300)
  })

  it('combines department, squad and idea filters without reducing the program target', () => {
    const data = fixture()
    const filters = { ...emptyFilters(), departments: ['A'], squads: ['s1'], ideas: ['i1'] }
    const model = selectDashboard(data, filters, now)
    expect(model.ideas.map(idea => idea.id)).toEqual(['i1'])
    expect(model.actual).toBe(50)
    expect(model.annualForecast).toBe(100)
    expect(model.target).toBe(15_000_000)
    expect(model.approval).toBe(100)
    expect(model.approvedCount).toBe(1)
    expect(model.implementedCount).toBe(1)
    expect(reconcileFilters(data, { ...filters, departments: ['B'] }).ideas).toEqual([])
  })

  it('counts both LI4 and LI5 as approved and handles an empty selection', () => {
    expect(selectDashboard(fixture(), emptyFilters(), now).approval).toBeCloseTo(200 / 3)
    const empty = selectDashboard(fixture(), { ...emptyFilters(), departments: ['missing'] }, now)
    expect(empty.approval).toBeNull()
    expect(empty.actual).toBe(0)
    expect(empty.ideaRows).toHaveLength(0)
  })

  it('handles completed years, future years and the full-year view', () => {
    const data = fixture()
    expect(selectDashboard(data, emptyFilters(), new Date(2027, 0, 1)).throughMonth).toBe(12)
    const future = selectDashboard(data, emptyFilters(), new Date(2025, 11, 1))
    expect(future.throughMonth).toBe(0)
    expect(future.periodAchievement).toBeNull()
    expect(future.actual).toBe(0)
    const full = selectDashboard(data, { ...emptyFilters(), period: 'year' }, now)
    expect(full.actual).toBe(300)
    expect(full.series).toHaveLength(12)
  })

  it('preserves consolidated series but never invents monthly breakdowns for annual-only ideas', () => {
    const data = fixture()
    data.mce = emptyMceState()
    const all = selectDashboard(data, emptyFilters(), now)
    expect(all.series?.[0].actual).toBe(data.monthlySavings[0].actual)
    const filtered = selectDashboard(data, { ...emptyFilters(), ideas: ['i0'] }, now)
    expect(filtered.series).toBeNull()
    expect(filtered.actual).toBeNull()
    expect(filtered.annualActual).toBe(900)
    expect(filtered.ideaRows[0].monthlyAvailable).toBe(false)
  })

  it('does not reuse another year’s managed financial amounts', () => {
    const data = fixture()
    data.year = 2027
    const model = selectDashboard(data, { ...emptyFilters(), ideas: ['i0'], period: 'year' }, now)
    expect(model.actual).toBe(0)
    expect(model.annualForecast).toBe(0)
  })

  it('uses an annual basis for every ranked row when mixing detailed and annual-only ideas', () => {
    const data = fixture()
    data.mce!.forecasts = data.mce!.forecasts.filter(row => row.ideaId !== 'i1')
    data.mce!.actuals = data.mce!.actuals.filter(row => row.ideaId !== 'i1')
    const model = selectDashboard(data, emptyFilters(), now)
    expect(model.squads.find(row => row.id === 's1')?.actual).toBe(1000)
    expect(model.ideaRows.every(row => row.annual)).toBe(true)
    expect(model.actual).toBe(100)
  })
})
