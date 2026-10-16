import type { AppSnapshot, Idea } from '../../../types/domain'
import { isApprovedIdeaStatus, IMPLEMENTED_IDEA_STATUS } from '../../../lib/ideaStatus'
import { monthNames } from '../../../lib/utils/formatters'

export const PROGRAM_TARGET = 15_000_000
export const MONTHLY_TARGET = PROGRAM_TARGET / 12
export type DashboardPageId = 'executive' | 'squads' | 'ideas' | 'highcharts'
export interface DashboardFilters {
  departments: string[]
  squads: string[]
  ideas: string[]
  period: 'ytd' | 'year'
}
export const emptyFilters = (): DashboardFilters => ({ departments: [], squads: [], ideas: [], period: 'ytd' })

export function eligibleIdeas(data: AppSnapshot, filters: DashboardFilters): Idea[] {
  return data.ideas.filter(idea => (!filters.departments.length || filters.departments.includes(idea.department)) &&
    (!filters.squads.length || filters.squads.includes(idea.squadId)))
}

export function reconcileFilters(data: AppSnapshot, filters: DashboardFilters): DashboardFilters {
  const eligible = new Set(eligibleIdeas(data, filters).map(idea => idea.id))
  return { ...filters, ideas: filters.ideas.filter(id => eligible.has(id)) }
}

export interface FinancialRow {
  id: string
  name: string
  actual: number
  forecast: number
  approved: number
  count: number
  approvedCount: number
  approval: number | null
  monthlyAvailable: boolean
  annual: boolean
}

export function selectDashboard(data: AppSnapshot, filters: DashboardFilters, now = new Date()) {
  const year = data.year ?? now.getFullYear()
  const elapsed = year < now.getFullYear() ? 12 : year > now.getFullYear() ? 0 : now.getMonth() + 1
  const throughMonth = filters.period === 'year' ? 12 : elapsed
  const ideas = eligibleIdeas(data, filters).filter(idea => !filters.ideas.length || filters.ideas.includes(idea.id))
  const selectedIds = new Set(ideas.map(idea => idea.id))
  const filtered = Boolean(filters.departments.length || filters.squads.length || filters.ideas.length)
  const mce = data.mce
  const tracked = new Set([...(mce?.forecasts ?? []), ...(mce?.actuals ?? [])].map(row => row.ideaId))
  const draftMonths = new Set(mce?.closures.filter(row => row.status === 'draft').map(row => row.month) ?? [])
  const forecasts = mce?.forecasts.filter(row => row.month.startsWith(`${year}-`)) ?? []
  const actuals = mce?.actuals.filter(row => row.month.startsWith(`${year}-`) && !draftMonths.has(row.month)) ?? []
  const hasMceRecords = Boolean(mce?.forecasts.length || mce?.actuals.length)
  const monthNumber = (date: string) => Number(date.slice(5, 7))
  const detailed = ideas.every(idea => tracked.has(idea.id))
  const monthlyAvailable = !filtered || detailed
  const series = monthlyAvailable ? monthNames.slice(0, throughMonth).map((month, index) => {
    const n = index + 1
    const consolidated = data.monthlySavings.find(row => row.monthNumber === n)
    return {
      month,
      actual: filtered || hasMceRecords ? actuals.filter(row => selectedIds.has(row.ideaId) && monthNumber(row.month) === n).reduce((sum, row) => sum + row.actual, 0) : consolidated?.actual ?? 0,
      forecast: filtered || hasMceRecords ? forecasts.filter(row => selectedIds.has(row.ideaId) && monthNumber(row.month) === n).reduce((sum, row) => sum + row.planned, 0) : consolidated?.forecast ?? 0,
      target: MONTHLY_TARGET,
    }
  }) : null
  let actualTotal = 0, forecastTotal = 0
  const cumulative = series?.map(row => {
    actualTotal += row.actual; forecastTotal += row.forecast
    return { ...row, actual: actualTotal, forecast: forecastTotal, target: MONTHLY_TARGET * (monthNames.indexOf(row.month) + 1) }
  }) ?? null
  // When any selected idea lacks dated records, compare all ranked rows on an annual basis.
  const financialFor = (list: Idea[], id: string, name: string, annual = !detailed): FinancialRow => {
    const ids = new Set(list.map(idea => idea.id))
    const managed = list.filter(idea => tracked.has(idea.id))
    const legacy = list.filter(idea => !tracked.has(idea.id))
    const managedIds = new Set(managed.map(idea => idea.id))
    const approvedCount = list.filter(idea => isApprovedIdeaStatus(idea.status)).length
    return {
      id, name, count: list.length, approvedCount,
      actual: actuals.filter(row => managedIds.has(row.ideaId) && (annual || monthNumber(row.month) <= throughMonth)).reduce((sum, row) => sum + row.actual, 0) + legacy.reduce((sum, idea) => sum + idea.actualSaving, 0),
      forecast: forecasts.filter(row => ids.has(row.ideaId)).reduce((sum, row) => sum + row.planned, 0) + legacy.reduce((sum, idea) => sum + idea.forecastSaving, 0),
      approved: list.filter(idea => isApprovedIdeaStatus(idea.status)).reduce((sum, idea) => sum + idea.approvedSaving, 0),
      approval: list.length ? approvedCount / list.length * 100 : null,
      monthlyAvailable: legacy.length === 0,
      annual,
    }
  }
  const totals = financialFor(ideas, 'total', 'Seleção')
  const annual = financialFor(ideas, 'annual', 'Ano', true)
  const actual = series ? actualTotal : null
  const annualForecast = filtered ? totals.forecast : hasMceRecords ? forecasts.filter(row => selectedIds.has(row.ideaId)).reduce((sum, row) => sum + row.planned, 0) : data.monthlySavings.reduce((sum, row) => sum + row.forecast, 0)
  const periodTarget = MONTHLY_TARGET * throughMonth
  return {
    year, throughMonth, filtered, ideas, series, cumulative, monthlyAvailable,
    actual, annualActual: annual.actual, annualForecast, approved: totals.approved,
    target: PROGRAM_TARGET, periodTarget,
    achievement: actual === null ? null : actual / PROGRAM_TARGET * 100,
    periodAchievement: actual === null || !periodTarget ? null : actual / periodTarget * 100,
    gap: actual === null ? null : Math.max(PROGRAM_TARGET - actual, 0),
    approval: totals.approval,
    approvedCount: totals.approvedCount,
    implementedCount: ideas.filter(idea => idea.status === IMPLEMENTED_IDEA_STATUS).length,
    squads: data.squads.map(squad => financialFor(ideas.filter(idea => idea.squadId === squad.id), squad.id, squad.name)).filter(row => row.count).sort((a, b) => b.actual - a.actual),
    departments: [...new Set(ideas.map(idea => idea.department))].map(name => financialFor(ideas.filter(idea => idea.department === name), name, name, true)).sort((a, b) => b.actual - a.actual),
    ideaRows: ideas.map(idea => ({ ...financialFor([idea], idea.id, idea.title), idea })).sort((a, b) => b.actual - a.actual),
  }
}
