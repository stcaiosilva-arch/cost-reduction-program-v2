import type {
  MceActual,
  MceActualInput,
  MceConfiguration,
  MceForecast,
  MceState,
} from '../../types/mce'

export const EPI_CUTOFF_DAY = 10
export const MCE_WINDOW_MONTHS = 13
export const MAX_MCE_AMOUNT = 999_999_999_999.99
export const MAX_MCE_VOLUME = 1_000_000_000
export const MAX_MCE_RATE = 999_999_999.999999

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    Number(value.slice(0, 4)) >= 1900 &&
    Number(value.slice(0, 4)) <= 2200
  )
}
export function validMonth(value: string) {
  return validDate(value) && value.endsWith('-01')
}
export function addMonths(month: string, count: number): string {
  if (!validMonth(month) || !Number.isInteger(count)) throw new Error('Competência inválida.')
  const date = new Date(`${month}T12:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + count)
  return date.toISOString().slice(0, 10)
}
export function previousMonth(now = new Date()): string {
  return addMonths(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`, -1)
}
export function mceWindow(epiDate: string): string[] {
  if (!validDate(epiDate)) throw new Error('Informe uma EPI Date válida.')
  const start = addMonths(
    `${epiDate.slice(0, 7)}-01`,
    Number(epiDate.slice(8)) > EPI_CUTOFF_DAY ? 1 : 0,
  )
  return Array.from({ length: MCE_WINDOW_MONTHS }, (_, index) => addMonths(start, index))
}
// Decimal rounding follows PostgreSQL numeric: halves away from zero.
const divideRounded = (numerator: bigint, denominator: bigint) => {
  const sign = numerator < 0n ? -1n : 1n
  const absolute = numerator < 0n ? -numerator : numerator
  return sign * ((absolute + denominator / 2n) / denominator)
}
const scaled = (value: number, precision: number): bigint => {
  if (!Number.isFinite(value)) throw new Error('Informe um número finito.')
  const [coefficient, exponent = '0'] = Math.abs(value).toString().split('e')
  const [whole, fraction = ''] = coefficient.split('.')
  const digits = BigInt(whole + fraction)
  const shift = precision + Number(exponent) - fraction.length
  const rounded =
    shift >= 0 ? digits * 10n ** BigInt(shift) : divideRounded(digits, 10n ** BigInt(-shift))
  return (value < 0 ? -1n : 1n) * rounded
}
export const roundMoney = (value: number) => Number(scaled(value, 2)) / 100
export function savingPerCar(annualSaving: number, annualVolume: number): number {
  if (!Number.isInteger(annualVolume) || annualVolume <= 0 || annualVolume > MAX_MCE_VOLUME)
    throw new Error('Volume anual deve ser um inteiro maior que zero.')
  return Number(divideRounded(scaled(annualSaving, 2) * 10_000n, BigInt(annualVolume))) / 1_000_000
}
export function multiplySaving(rate: number, volume: number): number {
  if (!Number.isInteger(volume) || volume < 0 || volume > MAX_MCE_VOLUME)
    throw new Error('Volume deve ser um inteiro não negativo.')
  const result = Number(divideRounded(scaled(rate, 6) * BigInt(volume), 10_000n)) / 100
  if (Math.abs(result) > MAX_MCE_AMOUNT)
    throw new Error('O resultado ultrapassa o limite de valor suportado.')
  return result
}
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_MCE_AMOUNT
const isVolume = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_MCE_VOLUME

export function validateConfiguration(config: MceConfiguration): string[] {
  const errors: string[] = []
  if (!config.ideaId) errors.push('Selecione uma ideia.')
  if (!['volume', 'direct'].includes(config.method)) errors.push('Selecione o método de cálculo.')
  if (!isAmount(config.annualSaving)) errors.push('Informe um Annual Saving MCE válido.')
  if (!validDate(config.epiDate)) errors.push('Informe uma EPI Date válida.')
  if (!Number.isInteger(config.bpYear) || config.bpYear < 1900 || config.bpYear > 2200)
    errors.push('Informe o ano-base do BP.')
  if (config.method === 'volume') {
    if (!isVolume(config.annualVolume) || config.annualVolume <= 0)
      errors.push('Volume anual BP deve ser um inteiro maior que zero.')
    if (config.monthlyVolumes.length !== 12 || !config.monthlyVolumes.every(isVolume))
      errors.push('Preencha os 12 volumes BP com inteiros não negativos.')
    else if (
      config.monthlyVolumes.reduce((sum, value) => sum + value, 0) !== config.annualVolume &&
      !config.mismatchReason.trim()
    )
      errors.push('A soma dos volumes BP difere do volume anual. Corrija ou justifique.')
    if (
      isAmount(config.annualSaving) &&
      isVolume(config.annualVolume) &&
      config.annualVolume > 0 &&
      Math.abs(savingPerCar(config.annualSaving, config.annualVolume)) > MAX_MCE_RATE
    )
      errors.push('O saving por carro ultrapassa o limite suportado pelo banco de dados.')
  } else if (config.monthlyValues.length !== 12 || !config.monthlyValues.every(isAmount))
    errors.push('Preencha os 12 valores mensais diretos.')
  return errors
}

export function generateForecasts(configuration: MceConfiguration): MceForecast[] {
  const errors = validateConfiguration(configuration)
  if (errors.length) throw new Error(errors.join(' '))
  const months = mceWindow(configuration.epiDate)
  const savingPerUnit =
    configuration.method === 'volume'
      ? savingPerCar(configuration.annualSaving, configuration.annualVolume!)
      : 0
  return months.map((month) => {
    const index = Number(month.slice(5, 7)) - 1
    const plannedVolume =
      configuration.method === 'volume' ? configuration.monthlyVolumes[index] : 0
    const planned =
      configuration.method === 'volume'
        ? multiplySaving(savingPerUnit, plannedVolume)
        : roundMoney(configuration.monthlyValues[index])
    return {
      ideaId: configuration.ideaId,
      month,
      plannedVolume,
      savingPerUnit,
      planned,
      carryOver: month.slice(0, 4) > months[0].slice(0, 4) ? planned : 0,
      method: configuration.method,
      basis: structuredClone(configuration),
    }
  })
}

export function calculateActual(forecast: MceForecast, input: MceActualInput): MceActual {
  if (input.ideaId !== forecast.ideaId) throw new Error('Ideia não corresponde à previsão.')
  if (!['entered', 'no_production', 'not_applicable'].includes(input.resolution))
    throw new Error('Resolução inválida.')
  if (input.resolution !== 'entered' && !input.reason.trim())
    throw new Error('Informe o motivo da resolução.')
  if (input.overrideValue !== null && (!isAmount(input.overrideValue) || !input.reason.trim()))
    throw new Error('Um ajuste exige valor válido e justificativa.')
  if (input.resolution !== 'entered' && input.overrideValue !== null)
    throw new Error('Remova o ajuste para registrar sem produção ou não aplicável.')
  let actual = 0
  if (input.resolution === 'entered') {
    if (forecast.method === 'volume') {
      if (!isVolume(input.volume))
        throw new Error('Informe o volume real; zero é diferente de não informado.')
      actual = multiplySaving(forecast.savingPerUnit, input.volume)
    } else {
      if (!isAmount(input.directValue)) throw new Error('Informe o saving real mensal.')
      actual = roundMoney(input.directValue)
    }
    if (input.overrideValue !== null) actual = roundMoney(input.overrideValue)
  }
  return {
    ...input,
    volume: input.resolution !== 'entered' ? 0 : input.volume,
    directValue: input.resolution !== 'entered' ? null : input.directValue,
    month: forecast.month,
    savingPerUnit: forecast.savingPerUnit,
    actual,
  }
}

export function summarizeMce(state: MceState, year: number, throughMonth = 12) {
  return Array.from({ length: Math.min(12, Math.max(0, throughMonth)) }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}-01`
    const forecasts = state.forecasts.filter((row) => row.month === month)
    const actualRows = state.actuals.filter((row) => row.month === month)
    const actualIdeaIds = new Set(actualRows.map((row) => row.ideaId))
    const planned = roundMoney(forecasts.reduce((sum, row) => sum + row.planned, 0))
    // A partial month is explicitly pending; it must not look like a completed zero.
    const complete =
      forecasts.length > 0 &&
      forecasts.every((row) => actualIdeaIds.has(row.ideaId))
    const actual =
      complete || (actualRows.length > 0 && !forecasts.length)
        ? roundMoney(actualRows.reduce((sum, row) => sum + row.actual, 0))
        : null
    return {
      month,
      planned,
      actual,
      carryOver: roundMoney(forecasts.reduce((sum, row) => sum + row.carryOver, 0)),
      variance: actual === null ? null : roundMoney(actual - planned),
      pending: forecasts.length > 0 && !complete,
    }
  })
}

export function accumulateMce(rows: ReturnType<typeof summarizeMce>) {
  let planned = 0, actual = 0, complete = true, hasActual = false
  return rows.map((row) => {
    planned = roundMoney(planned + row.planned)
    if (row.pending) complete = false
    if (row.actual !== null) { actual = roundMoney(actual + row.actual); hasActual = true }
    const totalActual = complete && hasActual ? actual : null
    return { ...row, planned, actual: totalActual, variance: totalActual === null ? null : roundMoney(totalActual - planned) }
  })
}
