import { describe, expect, it } from 'vitest'
import type { Idea } from '../../types/domain'
import { emptyMceState } from '../../types/mce'
import { buildMceWorkbook, parseBpPaste } from './workbook'

describe('parseBpPaste', () => {
  it('reads twelve integral Brazilian-formatted volumes', () => {
    expect(parseBpPaste('1.000\t2.000\t3.000\t4.000\t5.000\t6.000\t7.000\t8.000\t9.000\t10.000\t11.000\t12.000'))
      .toEqual([1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 11000, 12000])
  })

  it('rejects missing, fractional and negative values', () => {
    expect(() => parseBpPaste('1\t2')).toThrow(/12 valores/)
    expect(() => parseBpPaste('1\t2\t3\t4\t5\t6\t7\t8\t9\t10\t11,5\t12')).toThrow(/inteiro/)
    expect(() => parseBpPaste('1\t2\t3\t4\t5\t6\t7\t8\t9\t10\t11\t-1')).toThrow(/não negativo/)
  })

  it('não confunde ponto decimal com separador de milhar em volumes', () => {
    expect(parseBpPaste('1.000\t2\t3\t4\t5\t6\t7\t8\t9\t10\t11\t12')[0]).toBe(1000)
    expect(() => parseBpPaste('1.5\t2\t3\t4\t5\t6\t7\t8\t9\t10\t11\t12')).toThrow(/inteiro/)
    expect(() => parseBpPaste('1,5\t2\t3\t4\t5\t6\t7\t8\t9\t10\t11\t12')).toThrow(/inteiro/)
  })

  it('accepts negative decimal slots only for the direct monetary method', () => {
    const text = '-1.234,56\t0\t1,25\t2\t3\t4\t5\t6\t7\t8\t9\t10'
    expect(parseBpPaste(text, true)).toEqual([-1234.56, 0, 1.25, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(() => parseBpPaste(text)).toThrow(/não negativo/)
  })
})

describe('buildMceWorkbook', () => {
  it('exports the complete matrix and neutralizes formula-like user text', async () => {
    const state = emptyMceState()
    state.configurations.push({
      ideaId: '=idea', method: 'volume', annualSaving: 1200, annualVolume: 120,
      epiDate: '2026-01-10', bpYear: 2026, monthlyVolumes: Array(12).fill(10),
      monthlyValues: Array(12).fill(0), mismatchReason: '', notes: '+unsafe',
    })
    state.forecasts.push({
      ideaId: '=idea', month: '2026-01-01', plannedVolume: 10, savingPerUnit: 10,
      planned: 100, carryOver: 0, method: 'volume', basis: state.configurations[0],
    })
    state.actuals.push({
      ideaId: '=idea', month: '2026-01-01', volume: 9, directValue: null, resolution: 'entered',
      overrideValue: null, reason: '', notes: '', savingPerUnit: 10, actual: 90,
    })
    const ideas = [{ id: '=idea', mbiId: '@mbi', title: '-title' }] as Idea[]
    const workbook = await buildMceWorkbook(state, ideas, 2026)
    const sheet = workbook.getWorksheet('MCE 2026')!

    expect(sheet.getCell('A3').value).toBe("'=idea")
    expect(sheet.getCell('B3').value).toBe("'@mbi")
    expect(sheet.getCell('C3').value).toBe("'-title")
    expect(sheet.getCell('K3').value).toBe(100)
    expect(sheet.getCell('W3').value).toBe(100)
    expect(sheet.getCell('X3').value).toBe(90)
    expect(sheet.getCell('AJ3').value).toBe(90)
    expect(sheet.getCell('AK3').value).toBe(0)
  }, 30_000)
})
