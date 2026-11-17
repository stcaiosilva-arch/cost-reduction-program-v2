import { describe, expect, it } from 'vitest'
import type { AppSnapshot, Idea } from '../../types/domain'
import { buildReportMetrics, memberOwnFilters, reportPeriod } from './reportModel'

const idea = (changes: Partial<Idea>): Idea => ({ id: crypto.randomUUID(), title: 'Ideia', description: '', category: 'Material', type: 'Parts', status: 'Com Saving Estimado (LI3)', squadId: 's1', department: '', owner: 'Ana', creator: 'Ana', expectedSaving: 100, approvedSaving: 0, forecastSaving: 80, actualSaving: 0, createdAt: '2026-02-10', plannedImplementation: '2026-05-01', validation: '', priority: 'Média', risk: 'Médio', tags: [], comments: 0, attachments: 0, history: [], ...changes })
const data: AppSnapshot = { year: 2026, profiles: [], squads: [], monthlySavings: [], meetings: [], actions: [], mbi: [], notifications: [], generatedReports: [], ideas: [idea({ ownerProfileId: 'p1' }), idea({ owner: 'Bruno', ownerProfileId: 'p2', createdAt: '2026-09-01', expectedSavingKnown: false, expectedSaving: 0 })] }

describe('reportModel', () => {
  it('aplica semestre, pessoa e categoria no mesmo conjunto usado pelos indicadores', () => {
    const metrics = buildReportMetrics(data, { type: 'ideas', ...reportPeriod(2026, 'first-half'), ownerProfileId: 'p1', category: 'Material' })
    expect(metrics.totalIdeas).toBe(1)
    expect(metrics.forecast).toBe(80)
  })

  it('não contabiliza saving ausente como valor informado', () => {
    const metrics = buildReportMetrics(data, { type: 'ideas' })
    expect(metrics.withoutSaving).toBe(1)
    expect(metrics.expected).toBe(100)
  })

  it('identifica os próprios resultados por profile id sem atribuir homônimos pelo nome', () => {
    expect(memberOwnFilters('p1', 'Ana', data, { type: 'ideas' }).ownerProfileId).toBe('p1')
    expect(memberOwnFilters('legacy', 'Ana', data, { type: 'ideas' }).ownerProfileId).toBe('legacy')
  })

  it('exclui ideias sem data dos períodos e mantém forecast zero nos rankings', () => {
    const sample = { ...data, ideas: [idea({ createdAt: '', forecastSaving: 100 }), idea({ createdAt: '2026-02-01', forecastSaving: 0, expectedSaving: 900 })] }
    const metrics = buildReportMetrics(sample, { type: 'ideas', ...reportPeriod(2026, 'year') })
    expect(metrics.totalIdeas).toBe(1)
    expect(metrics.forecast).toBe(0)
    expect(metrics.byType[0].value).toBe(0)
  })

  it('não reaproveita série mensal de outro exercício', () => {
    const sample = { ...data, monthlySavings: [{ month: 'Jan', monthNumber: 1, target: 50, expected: 60, forecast: 60, actual: 40, cumulativeTarget: 50, cumulativeForecast: 60, cumulativeActual: 40 }] }
    expect(buildReportMetrics(sample, { type: 'ideas', ...reportPeriod(2025, 'year') }).monthlyAvailable).toBe(false)
    expect(buildReportMetrics(sample, { type: 'ideas', ...reportPeriod(2026, 'year') }).monthlyActual).toBe(40)
  })

  it('usa aprovação para o recorte escolhido e preserva o squad de origem', () => {
    const sample = { ...data, ideas: [idea({ createdAt: '2026-02-01', squadId: 's2', origin: { year: 2026, squadId: 's1', recordedAt: '2026-02-01' }, historical: { sourceHash: 'x', sheet: 'COST SAVING IDEAS (ALL)', rows: [1], originalResponsible: 'Ana', originalSquads: ['s1'], lastStatusUpdateYear: 2027, originYear: 2026, originSquadId: 's1', annualSaving: 100, approvedAt: '2027-03-01', importedAt: '2027-03-02', decisionReason: 'importado' } })] }
    expect(buildReportMetrics(sample, { type: 'ideas', ...reportPeriod(2027, 'year'), dateBasis: 'approved', squadId: 's1' }).totalIdeas).toBe(1)
    expect(buildReportMetrics(sample, { type: 'ideas', ...reportPeriod(2027, 'year'), dateBasis: 'created' }).totalIdeas).toBe(0)
  })
})
