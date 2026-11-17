// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { mockSnapshot } from '../../mocks/data'
import { generateReportPdf, monthlyRowsForPeriod, reportYear } from './reportGenerator'
import type { ReportType } from '../../types/domain'

describe('generateReportPdf', () => {
  it.each<ReportType>(['executive-summary', 'ideas', 'saving-mce', 'actions'])('gera um PDF válido para %s', (type) => {
    const result = generateReportPdf({ ...mockSnapshot, year: 2026 }, { type, dateFrom: '2026-01-01', dateTo: '2026-12-31' })
    expect(result.fileName).toContain(type)
    expect(result.blob.type).toBe('application/pdf')
    expect(result.blob.size).toBeGreaterThan(500)
  })

  it('usa o ano do snapshot ao comparar competências mensais', () => {
    const data = { ...mockSnapshot, year: 2031 }
    expect(reportYear(data)).toBe(2031)
    expect(monthlyRowsForPeriod(data, { dateFrom: '2031-03-01', dateTo: '2031-05-31' }).map((month) => month.monthNumber)).toEqual([3, 4, 5])
    expect(monthlyRowsForPeriod(data, { dateFrom: '2026-01-01', dateTo: '2026-12-31' })).toHaveLength(0)
  })

  it('aceita filtros específicos de ideias sem alterar o snapshot', () => {
    const before = mockSnapshot.ideas.length
    generateReportPdf(mockSnapshot, { type: 'ideas', squadId: 'squad-1', ideaStatus: 'Com Saving Estimado (LI3)', ideaType: 'Package' })
    expect(mockSnapshot.ideas).toHaveLength(before)
  })

  it('exporta ideia histórica sem datas ou saving conhecido e inclui crédito anual no executivo', async () => {
    const data={...mockSnapshot,ideas:[{...mockSnapshot.ideas[0],createdAt:'',plannedImplementation:'',expectedSaving:0,expectedSavingKnown:false}],annualCredits:{year:2027,total:100,ideas:1,squads:[{squadId:'squad-1',value:1000,approved:100}]}}
    const ideas=generateReportPdf(data,{type:'ideas'})
    expect(ideas.blob.size).toBeGreaterThan(500)
    const executive=generateReportPdf(data,{type:'executive-summary'})
    expect(await executive.blob.text()).toContain('/Count 2')
  })
})
