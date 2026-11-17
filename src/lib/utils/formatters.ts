export const formatBRL = (value: number, compact = false) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 2,
  }).format(value)

export const formatNumber = (value: number) => new Intl.NumberFormat('pt-BR').format(value)
export const formatPercent = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(value / 100)
const parseDate = (value: string) => new Date(value.includes('T') ? value : `${value}T12:00:00Z`)
export const formatDate = (value: string) => Number.isFinite(parseDate(value).getTime()) ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(parseDate(value)) : 'Não informada'
export const formatShortDate = (value: string) => Number.isFinite(parseDate(value).getTime()) ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(parseDate(value)) : 'Não informada'
export const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

export const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' ')
