import { describe, expect, it } from 'vitest'
import { mockSnapshot } from '../../mocks/data'
import type { MceActual, MceClosure, MceForecast } from '../../types/mce'
import { emptyMceState } from '../../types/mce'
import { withMceSnapshot } from './snapshot'

const forecast = (ideaId: string, month: string, planned: number, carryOver = 0): MceForecast => ({
  ideaId, month, plannedVolume: 0, savingPerUnit: 0, planned, carryOver,
  method: 'direct', basis: null,
})

const actual = (ideaId: string, month: string, value: number): MceActual => ({
  ideaId, month, volume: null, directValue: value, resolution: 'entered', overrideValue: null,
  reason: '', notes: '', savingPerUnit: 0, actual: value,
})

const closure = (month: string, status: 'draft' | 'closed'): MceClosure => ({
  month, status, revision: 1, closedAt: status === 'closed' ? `${month}T12:00:00Z` : null,
  closedBy: status === 'closed' ? 'user-1' : null, updatedAt: `${month}T12:00:00Z`,
})

describe('withMceSnapshot', () => {
  it('consolida actual fechado, exclui draft e mantém histórico sem closure', () => {
    const ideaId = mockSnapshot.ideas[0].id
    const state = emptyMceState()
    state.forecasts = [forecast(ideaId, '2031-01-01', 100), forecast(ideaId, '2031-02-01', 200), forecast(ideaId, '2031-03-01', 300)]
    state.actuals = [actual(ideaId, '2031-01-01', 90), actual(ideaId, '2031-02-01', 180), actual(ideaId, '2031-03-01', 270)]
    state.closures = [closure('2031-01-01', 'closed'), closure('2031-02-01', 'draft')]

    const snapshot = withMceSnapshot(mockSnapshot, state, 2031)
    expect(snapshot.monthlySavings[0].actual).toBe(90)
    expect(snapshot.monthlySavings[1].actual).toBe(0)
    expect(snapshot.monthlySavings[2].actual).toBe(270)
    expect(snapshot.ideas.find((idea) => idea.id === ideaId)?.actualSaving).toBe(360)
  })

  it('não soma carry-over novamente ao planned e respeita o ano solicitado', () => {
    const ideaId = mockSnapshot.ideas[0].id
    const state = emptyMceState()
    state.forecasts = [
      forecast(ideaId, '2030-01-01', 50, 50),
      forecast(ideaId, '2031-01-01', 100, 100),
      forecast(ideaId, '2032-01-01', 200, 200),
    ]

    const snapshot = withMceSnapshot(mockSnapshot, state, 2031)
    expect(snapshot.year).toBe(2031)
    expect(snapshot.monthlySavings[0].forecast).toBe(100)
    expect(snapshot.ideas.find((idea) => idea.id === ideaId)?.forecastSaving).toBe(100)
  })

  it('preserva os savings legados das ideias não acompanhadas pelo MCE', () => {
    const tracked = mockSnapshot.ideas[0]
    const legacy = mockSnapshot.ideas[1]
    const state = emptyMceState()
    state.forecasts = [forecast(tracked.id, '2031-01-01', 123)]
    state.actuals = [actual(tracked.id, '2031-01-01', 111)]

    const snapshot = withMceSnapshot(mockSnapshot, state, 2031)
    const preserved = snapshot.ideas.find((idea) => idea.id === legacy.id)!
    expect(preserved.forecastSaving).toBe(legacy.forecastSaving)
    expect(preserved.actualSaving).toBe(legacy.actualSaving)
  })
})
