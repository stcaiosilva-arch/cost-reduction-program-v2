import { describe, expect, it } from 'vitest'
import type { MceActualInput, MceConfiguration } from '../../types/mce'
import { emptyMceState } from '../../types/mce'
import { accumulateMce, calculateActual, generateForecasts, mceWindow, roundMoney, savingPerCar, summarizeMce } from './calculations'

const volumeConfiguration = (overrides: Partial<MceConfiguration> = {}): MceConfiguration => ({
  ideaId: 'idea-1', method: 'volume', annualSaving: 1200, annualVolume: 120,
  epiDate: '2026-01-10', bpYear: 2026, monthlyVolumes: Array(12).fill(10),
  monthlyValues: Array(12).fill(0), mismatchReason: '', notes: '', ...overrides,
})

const entered = (overrides: Partial<MceActualInput> = {}): MceActualInput => ({
  ideaId: 'idea-1', volume: 0, directValue: null, resolution: 'entered',
  overrideValue: null, reason: '', notes: '', ...overrides,
})

describe('MCE window and forecast', () => {
  it('rounds decimal halves away from zero, including scientific notation', () => {
    expect(roundMoney(1.005)).toBe(1.01)
    expect(roundMoney(-1.005)).toBe(-1.01)
    expect(roundMoney(2.675)).toBe(2.68)
    expect(roundMoney(1e-7)).toBe(0)
    expect(savingPerCar(1.005, 1)).toBe(1.01)
  })
  it('starts on the EPI month through day 10 and on the next month after day 10', () => {
    expect(mceWindow('2026-01-10')[0]).toBe('2026-01-01')
    expect(mceWindow('2026-01-11')[0]).toBe('2026-02-01')
  })

  it('contains exactly 13 consecutive months across the year boundary', () => {
    const months = mceWindow('2026-12-11')
    expect(months).toHaveLength(13)
    expect(months[0]).toBe('2027-01-01')
    expect(months[12]).toBe('2028-01-01')
  })

  it('reuses the BP month slots and marks only later-year values as carry-over', () => {
    const forecasts = generateForecasts(volumeConfiguration({ epiDate: '2026-11-10' }))
    expect(forecasts.map((row) => row.plannedVolume)).toEqual([10, 10, ...Array(10).fill(10), 10])
    expect(forecasts.filter((row) => row.carryOver !== 0).map((row) => row.month))
      .toEqual(forecasts.slice(2).map((row) => row.month))
    expect(forecasts[0].carryOver).toBe(0)
    expect(forecasts[2].carryOver).toBe(forecasts[2].planned)
  })

  it('keeps the unit rate at six decimals before multiplying and rounds money once', () => {
    expect(savingPerCar(10, 3)).toBe(3.333333)
    const forecasts = generateForecasts(volumeConfiguration({
      annualSaving: 10, annualVolume: 3, monthlyVolumes: Array(12).fill(3), mismatchReason: 'BP sazonal repetido',
    }))
    expect(forecasts[0].savingPerUnit).toBe(3.333333)
    expect(forecasts[0].planned).toBe(10)
  })

  it('supports negative direct monetary amounts', () => {
    const forecasts = generateForecasts(volumeConfiguration({
      method: 'direct', annualVolume: null, monthlyValues: [-12.34, ...Array(11).fill(0)],
    }))
    expect(forecasts[0].planned).toBe(-12.34)
  })
})

describe('actual and summary semantics', () => {
  it('accumulates PLAN and REAL without hiding missing prior entries', () => {
    const rows = [
      { month: '2026-01-01', planned: 100, actual: 90, carryOver: 0, variance: -10, pending: false },
      { month: '2026-02-01', planned: 100, actual: null, carryOver: 0, variance: null, pending: true },
      { month: '2026-03-01', planned: 100, actual: 110, carryOver: 0, variance: 10, pending: false },
    ]
    expect(accumulateMce(rows).map(row => [row.planned, row.actual])).toEqual([[100, 90], [200, null], [300, null]])
    rows[1] = { ...rows[1], actual: 100, variance: 0, pending: false }
    expect(accumulateMce(rows)[2]).toMatchObject({ planned: 300, actual: 300, variance: 0 })
  })
  const forecast = generateForecasts(volumeConfiguration())[0]

  it('distinguishes an entered zero from a missing volume', () => {
    expect(calculateActual(forecast, entered({ volume: 0 })).actual).toBe(0)
    expect(() => calculateActual(forecast, entered({ volume: null }))).toThrow(/volume real/i)
  })

  it('requires a reason for overrides and applies a justified override', () => {
    expect(() => calculateActual(forecast, entered({ volume: 10, overrideValue: 95 }))).toThrow(/justificativa/i)
    expect(calculateActual(forecast, entered({ volume: 10, overrideValue: 95, reason: 'Nota fiscal validada' })).actual).toBe(95)
  })

  it('keeps pending actuals null and does not add carry-over to planned', () => {
    const state = emptyMceState()
    state.forecasts = [{ ...forecast, planned: 100, carryOver: 100 }]
    expect(summarizeMce(state, 2026, 1)[0]).toMatchObject({ planned: 100, carryOver: 100, actual: null, variance: null })
    state.actuals = [calculateActual(forecast, entered({ volume: 0 }))]
    expect(summarizeMce(state, 2026, 1)[0]).toMatchObject({ planned: 100, carryOver: 100, actual: 0, variance: -100 })
  })
})
