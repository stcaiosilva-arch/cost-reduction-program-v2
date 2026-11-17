import type { AppSnapshot, Idea, MonthlySaving, ReportFilterRequest } from '../../types/domain'
import { resolveOwnerProfileId } from '../../lib/memberIdeas'

export interface ReportGroup { key: string; label: string; count: number; value: number; share: number }
export interface ReportMetrics {
  ideas: Idea[]; totalIdeas: number; expected: number; approved: number; forecast: number; actual: number
  withoutSaving: number; belowExpected: number
  byStatus: ReportGroup[]; byType: ReportGroup[]; byCategory: ReportGroup[]; byOwner: ReportGroup[]; bySquad: ReportGroup[]
  topIdeas: Idea[]; monthly: MonthlySaving[]; monthlyAvailable: boolean
  monthlyTarget: number; monthlyForecast: number; monthlyActual: number; achievement: number | null
}

/** Idea amounts describe whole ideas; monthly amounts describe one accounting month. */
export const REPORT_INDICATORS = {
  expected: { label: 'Esperado', unit: 'BRL por ideia', meaning: 'Potencial estimado na ideia' },
  approved: { label: 'Aprovado', unit: 'BRL por ideia', meaning: 'Valor aprovado registrado na ideia' },
  forecast: { label: 'Previsto', unit: 'BRL por ideia', meaning: 'Previsão registrada na ideia' },
  actual: { label: 'Realizado', unit: 'BRL por ideia', meaning: 'Resultado registrado na ideia' },
  monthly: { label: 'Evolução mensal', unit: 'BRL por mês', meaning: 'Valores reconhecidos no exercício do snapshot' },
} as const
const normalize = (value?: string) => (value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
const amount = (value: number | null | undefined) => typeof value === 'number' && Number.isFinite(value) ? value : 0
const date = (value?: string) => /^\d{4}-\d{2}-\d{2}/.test(value ?? '') ? value!.slice(0, 10) : undefined
const ownerId = (data: AppSnapshot, idea: Idea) => idea.ownerProfileId ?? idea.historical?.ownerProfileId ?? (idea.historical ? undefined : resolveOwnerProfileId(data, idea.squadId, idea.owner))
const referenceDate = (idea: Idea, basis: ReportFilterRequest['dateBasis']) => {
  if (basis === 'approved') return date(idea.annualApproval?.approvedAt ?? idea.historical?.approvedAt ?? idea.history.filter((entry) => entry.status.includes('Aprovadas')).at(-1)?.date)
  if (basis === 'implemented') return date(idea.actualImplementation ?? idea.history.filter((entry) => entry.status.includes('Implementadas')).at(-1)?.date)
  if (basis === 'origin') return idea.origin?.year ? `${idea.origin.year}-01-01` : idea.historical?.originYear ? `${idea.historical.originYear}-01-01` : undefined
  return date(idea.createdAt) ?? date(idea.origin?.recordedAt)
}
export function reportPeriod(year: number, preset: 'year' | 'first-half' | 'second-half') {
  if (preset === 'first-half') return { dateFrom: `${year}-01-01`, dateTo: `${year}-06-30` }
  if (preset === 'second-half') return { dateFrom: `${year}-07-01`, dateTo: `${year}-12-31` }
  return { dateFrom: `${year}-01-01`, dateTo: `${year}-12-31` }
}
export function filterReportIdeas(data: AppSnapshot, filters: ReportFilterRequest) {
  return data.ideas.filter((idea) => {
    const day = referenceDate(idea, filters.dateBasis)
    return (!(filters.dateFrom || filters.dateTo) || Boolean(day))
      && (!filters.dateFrom || Boolean(day && day >= filters.dateFrom))
      && (!filters.dateTo || Boolean(day && day <= filters.dateTo))
      && (!filters.squadId || (idea.origin?.squadId ?? idea.historical?.originSquadId ?? idea.squadId) === filters.squadId)
      && (!filters.ownerProfileId || ownerId(data, idea) === filters.ownerProfileId)
      && (!filters.ownerName || (!ownerId(data, idea) && normalize(idea.owner) === normalize(filters.ownerName)))
      && (!filters.category || normalize(idea.category) === normalize(filters.category))
      && (!filters.ideaType || idea.type === filters.ideaType)
      && (!filters.ideaStatus || idea.status === filters.ideaStatus)
  })
}
/** Consolidated monthly data belongs to snapshot.year only. */
export function reportMonthlyRows(data: AppSnapshot, filters: ReportFilterRequest): MonthlySaving[] {
  const year = data.year ?? new Date().getFullYear()
  if ((filters.dateFrom && Number(filters.dateFrom.slice(0, 4)) !== year) || (filters.dateTo && Number(filters.dateTo.slice(0, 4)) !== year)) return []
  const narrowed = Boolean(filters.ownerProfileId || filters.ownerName || filters.category || filters.ideaType || filters.ideaStatus || (filters.squadId && (data.squads.length !== 1 || data.squads[0].id !== filters.squadId)))
  if (narrowed && !data.mce) return []
  const ids = narrowed ? new Set(filterReportIdeas(data, filters).map((idea) => idea.id)) : null
  if (ids && data.mce && !data.mce.forecasts.some((item) => ids.has(item.ideaId)) && !data.mce.actuals.some((item) => ids.has(item.ideaId))) return []
  return data.monthlySavings.filter((row) => {
    const prefix = `${year}-${String(row.monthNumber).padStart(2, '0')}`
    return (!filters.dateFrom || `${prefix}-31` >= filters.dateFrom) && (!filters.dateTo || `${prefix}-01` <= filters.dateTo)
  }).map((row) => {
    if (!ids || !data.mce) return row
    const prefix = `${year}-${String(row.monthNumber).padStart(2, '0')}`
    const forecast = data.mce.forecasts.filter((item) => item.month.startsWith(prefix) && ids.has(item.ideaId)).reduce((sum, item) => sum + amount(item.planned), 0)
    const actual = data.mce.actuals.filter((item) => item.month.startsWith(prefix) && ids.has(item.ideaId) && !data.mce?.closures.some((closure) => closure.month === item.month && closure.status === 'draft')).reduce((sum, item) => sum + amount(item.actual), 0)
    return { ...row, target: 0, forecast, actual, expected: forecast, cumulativeTarget: 0, cumulativeForecast: 0, cumulativeActual: 0 }
  })
}
export function buildReportMetrics(data: AppSnapshot, filters: ReportFilterRequest): ReportMetrics {
  const ideas = filterReportIdeas(data, filters)
  const group = (key: (idea: Idea) => [string, string]): ReportGroup[] => {
    const rows = new Map<string, ReportGroup>()
    for (const idea of ideas) {
      const [id, label] = key(idea)
      const row = rows.get(id) ?? { key: id, label: label || 'Não informado', count: 0, value: 0, share: 0 }
      row.count += 1; row.value += amount(idea.forecastSaving); rows.set(id, row)
    }
    return [...rows.values()].map((row) => ({ ...row, share: ideas.length ? row.count / ideas.length * 100 : 0 })).sort((a, b) => b.value - a.value || b.count - a.count)
  }
  const monthly = reportMonthlyRows(data, filters)
  const monthlyTarget = monthly.reduce((sum, row) => sum + amount(row.target), 0)
  const monthlyForecast = monthly.reduce((sum, row) => sum + amount(row.forecast), 0)
  const monthlyActual = monthly.reduce((sum, row) => sum + amount(row.actual), 0)
  const squadName = new Map(data.squads.map((squad) => [squad.id, squad.name]))
  return {
    ideas, totalIdeas: ideas.length,
    expected: ideas.reduce((sum, idea) => sum + (idea.expectedSavingKnown === false ? 0 : amount(idea.expectedSaving)), 0),
    approved: ideas.reduce((sum, idea) => sum + amount(idea.approvedSaving), 0),
    forecast: ideas.reduce((sum, idea) => sum + amount(idea.forecastSaving), 0),
    actual: ideas.reduce((sum, idea) => sum + amount(idea.actualSaving), 0),
    withoutSaving: ideas.filter((idea) => idea.expectedSavingKnown === false || idea.expectedSaving == null).length,
    belowExpected: ideas.filter((idea) => (idea.status.includes('Aprovadas') || idea.status.includes('Implementadas')) && idea.expectedSavingKnown !== false && amount(idea.actualSaving) < amount(idea.expectedSaving)).length,
    byStatus: group((idea) => [idea.status, idea.status]), byType: group((idea) => [idea.type, idea.type]),
    byCategory: group((idea) => [normalize(idea.category), idea.category]),
    byOwner: group((idea) => [ownerId(data, idea) ?? `legacy:${normalize(idea.owner)}:${idea.origin?.squadId ?? idea.squadId}`, idea.owner]),
    bySquad: group((idea) => { const id = idea.origin?.squadId ?? idea.historical?.originSquadId ?? idea.squadId; return [id, squadName.get(id) ?? id] }),
    topIdeas: [...ideas].sort((a, b) => amount(b.actualSaving) - amount(a.actualSaving)).slice(0, 5),
    monthly, monthlyAvailable: monthly.length > 0, monthlyTarget, monthlyForecast, monthlyActual,
    achievement: monthlyTarget > 0 ? monthlyActual / monthlyTarget * 100 : null,
  }
}
export function memberOwnFilters(profileId: string, _profileName: string, _data: AppSnapshot, base: ReportFilterRequest): ReportFilterRequest {
  return { ...base, ownerProfileId: profileId, ownerName: undefined }
}
