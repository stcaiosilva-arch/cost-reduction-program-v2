// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { mockSnapshot } from '../../mocks/data'
import { generateReportPdf } from './reportGenerator'
import type { ReportType } from '../../types/domain'

describe('generateReportPdf', () => {
  it.each<ReportType>(['executive-summary', 'ideas', 'saving-mce', 'actions'])('gera um PDF válido para %s', (type) => {
    const result = generateReportPdf(mockSnapshot, { type, dateFrom: '2026-01-01', dateTo: '2026-12-31' })
    expect(result.fileName).toContain(type)
    expect(result.blob.type).toBe('application/pdf')
    expect(result.blob.size).toBeGreaterThan(500)
  })

  it('aceita filtros específicos de ideias sem alterar o snapshot', () => {
    const before = mockSnapshot.ideas.length
    generateReportPdf(mockSnapshot, { type: 'ideas', squadId: 'squad-1', ideaStatus: 'Validation', ideaType: 'Package' })
    expect(mockSnapshot.ideas).toHaveLength(before)
  })
})
