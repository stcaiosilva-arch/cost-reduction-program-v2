export interface MbiParts {
  month: number
  year: number
  number: number
}

const MBI_PATTERN = /^MBI-(\d{1,2})-(\d{4})-(\d{4})$/

export function buildMbiId(month: number, year: number, number: number): string | undefined {
  if (!Number.isInteger(month) || month < 1 || month > 12) return undefined
  if (!Number.isInteger(year) || year < 1000 || year > 9999) return undefined
  if (!Number.isInteger(number) || number < 1 || number > 9999) return undefined
  return `MBI-${month}-${year}-${String(number).padStart(4, '0')}`
}

export function parseMbiId(value: string | undefined): MbiParts | undefined {
  if (!value) return undefined
  const match = MBI_PATTERN.exec(value)
  if (!match) return undefined
  const parts = { month: Number(match[1]), year: Number(match[2]), number: Number(match[3]) }
  return buildMbiId(parts.month, parts.year, parts.number) === value ? parts : undefined
}

export function isCanonicalMbiId(value: string): boolean {
  return Boolean(parseMbiId(value))
}
