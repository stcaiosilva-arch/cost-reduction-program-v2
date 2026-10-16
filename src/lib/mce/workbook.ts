import type { Workbook, Worksheet } from 'exceljs'
import type { Idea } from '../../types/domain'
import type { MceState } from '../../types/mce'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const MONTH_ALIASES: Record<string, number> = {
  jan: 0, janeiro: 0, feb: 1, fev: 1, fevereiro: 1, mar: 2, marco: 2, march: 2,
  apr: 3, abr: 3, abril: 3, may: 4, mai: 4, maio: 4, jun: 5, junho: 5,
  jul: 6, julho: 6, aug: 7, ago: 7, agosto: 7, sep: 8, set: 8, setembro: 8,
  oct: 9, out: 9, outubro: 9, nov: 10, novembro: 10, dec: 11, dez: 11, dezembro: 11,
}

function normalize(value: unknown): string {
  return String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

const MAX_BP_FILE_BYTES = 5 * 1024 * 1024

function parseSlot(value: unknown, label: string, allowMoney: boolean): number {
  if (value === null || value === undefined || String(value).trim() === '') throw new Error(`${label}: volume em branco.`)
  let numberValue: number
  if (typeof value === 'number') numberValue = value
  else {
    const raw = String(value).trim().replace(/\s/g, '')
    if (!allowMoney && !/^\d+$/.test(raw) && !/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw) && !/^\d+,[0-9]+$/.test(raw)) {
      throw new Error(`${label}: informe um volume inteiro e não negativo.`)
    }
    const normalized = raw.includes(',')
      ? raw.replace(/\./g, '').replace(',', '.')
      : (/^\d{1,3}(\.\d{3})+$/.test(raw)) ? raw.replace(/\./g, '') : raw
    numberValue = Number(normalized)
  }
  if (!Number.isFinite(numberValue) || (!allowMoney && (numberValue < 0 || !Number.isInteger(numberValue))))
    throw new Error(`${label}: informe ${allowMoney ? 'um valor monetário válido' : 'um volume inteiro e não negativo'}.`)
  return numberValue
}

export function parseBpPaste(text: string, allowMoney = false): number[] {
  const cells = text.replace(/\r/g, '').split(/[\t\n]/).map((cell) => cell.trim())
  while (cells.length && cells[0] === '') cells.shift()
  while (cells.length && cells.at(-1) === '') cells.pop()
  if (cells.length !== 12) throw new Error('O BP deve conter exatamente 12 valores, de janeiro a dezembro.')
  return cells.map((cell, index) => parseSlot(cell, MONTHS[index], allowMoney))
}

function usedRows(sheet: Worksheet): unknown[][] {
  const rows: unknown[][] = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values: unknown[] = []
    for (let column = 1; column <= Math.max(sheet.columnCount, 2); column += 1) {
      const cell = row.getCell(column)
      const value = cell.value
      values.push(value && typeof value === 'object' && 'result' in value ? value.result : value)
    }
    rows.push(values)
  })
  return rows
}

function parseHorizontal(rows: unknown[][], allowMoney: boolean): number[] | null {
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex]
    for (let start = 0; start <= row.length - 12; start += 1) {
      const indexes = row.slice(start, start + 12).map((value) => MONTH_ALIASES[normalize(value)])
      if (indexes.every((value, index) => value === index)) {
        const values = rows[rowIndex + 1]?.slice(start, start + 12)
        if (!values || values.length !== 12) throw new Error('A linha de valores do BP está ausente.')
        return values.map((value, index) => parseSlot(value, MONTHS[index], allowMoney))
      }
    }
  }
  return null
}

function parseVertical(rows: unknown[][], allowMoney: boolean): number[] | null {
  const found = new Map<number, number>()
  let sawMonth = false
  for (const row of rows) {
    const monthIndex = MONTH_ALIASES[normalize(row[0])]
    if (monthIndex === undefined) continue
    sawMonth = true
    if (found.has(monthIndex)) throw new Error(`Mês duplicado no BP: ${MONTHS[monthIndex]}.`)
    found.set(monthIndex, parseSlot(row[1], MONTHS[monthIndex], allowMoney))
  }
  if (!sawMonth) return null
  if (found.size !== 12) throw new Error('O BP vertical deve conter cada mês de janeiro a dezembro uma única vez.')
  return MONTHS.map((_, index) => found.get(index)!)
}

export async function importBpWorkbook(file: File, allowMoney = false): Promise<number[]> {
  if (file.size > MAX_BP_FILE_BYTES) throw new Error('O arquivo excede o limite de 5 MB.')
  const ExcelJS = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const buffer = await file.arrayBuffer()
  await workbook.xlsx.load(buffer)
  if (!workbook.worksheets.length) throw new Error('A planilha não possui abas.')
  for (const sheet of workbook.worksheets) {
    const rows = usedRows(sheet)
    const horizontal = parseHorizontal(rows, allowMoney)
    if (horizontal) return horizontal
    const vertical = parseVertical(rows, allowMoney)
    if (vertical) return vertical
  }
  throw new Error('Não foi possível localizar um BP com os 12 meses na planilha.')
}

function safeText(value: unknown): string {
  const text = String(value ?? '')
  return /^[=+\-@]/.test(text) ? `'${text}` : text
}

function monthKey(year: number, index: number): string {
  return `${year}-${String(index + 1).padStart(2, '0')}-01`
}

export async function buildMceWorkbook(state: MceState, ideas: Idea[], year: number): Promise<Workbook> {
  const ExcelJS = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Cost Reduction Program'
  workbook.created = new Date()
  const sheet = workbook.addWorksheet(`MCE ${year}`, { views: [{ state: 'frozen', xSplit: 7, ySplit: 2 }] })
  const fixedHeaders = ['ID da ideia', 'MBI', 'Ideia', 'Método', 'Annual Saving MCE', 'Expected Saving', 'Annual BP', 'Saving/veículo', 'EPI Date', 'Notas']
  sheet.addRow([...fixedHeaders, 'PLAN', ...Array(12).fill(''), 'RESULT', ...Array(12).fill(''), 'CARRY OVER', ...Array(12).fill('')])
  sheet.mergeCells(1, 11, 1, 23)
  sheet.mergeCells(1, 24, 1, 36)
  sheet.mergeCells(1, 37, 1, 49)
  sheet.addRow([...fixedHeaders, ...MONTHS, 'Total', ...MONTHS, 'Total', ...MONTHS, 'Total'])
  const ideaById = new Map(ideas.map((idea) => [idea.id, idea]))

  const configById = new Map(state.configurations.map((config) => [config.ideaId, config]))
  const ideaIds = [...new Set([
    ...state.configurations.map((row) => row.ideaId),
    ...state.forecasts.map((row) => row.ideaId),
    ...state.actuals.map((row) => row.ideaId),
  ])]
  for (const ideaId of ideaIds) {
    const config = configById.get(ideaId) ?? state.forecasts.find((row) => row.ideaId === ideaId)?.basis ?? null
    const idea = ideaById.get(ideaId)
    const forecasts = state.forecasts.filter((item) => item.ideaId === ideaId)
    const plan = MONTHS.map((_, index) => forecasts.find((item) => item.month === monthKey(year, index))?.planned ?? 0)
    const result = MONTHS.map((_, index) => state.actuals.find((item) => item.ideaId === ideaId && item.month === monthKey(year, index))?.actual ?? null)
    const carry = MONTHS.map((_, index) => forecasts.find((item) => item.month === monthKey(year + 1, index))?.carryOver ?? 0)
    const rate = forecasts.find((item) => item.savingPerUnit !== 0)?.savingPerUnit ?? 0
    sheet.addRow([
      safeText(ideaId), safeText(idea?.mbiId), safeText(idea?.title), config?.method ?? forecasts[0]?.method ?? '',
      config?.annualSaving ?? null, idea?.expectedSaving ?? null, config?.annualVolume ?? null, rate,
      config?.epiDate ?? '', safeText(config ? config.notes || config.mismatchReason : ''),
      ...plan, plan.reduce((sum, value) => sum + value, 0),
      ...result, result.reduce<number>((sum, value) => sum + (value ?? 0), 0),
      ...carry, carry.reduce((sum, value) => sum + value, 0),
    ])
  }

  sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: 49 } }
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(2).font = { bold: true }
  for (let column = 11; column <= 23; column += 1) sheet.getCell(1, column).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E7D32' } }
  for (let column = 24; column <= 36; column += 1) sheet.getCell(1, column).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0288D1' } }
  for (let column = 37; column <= 49; column += 1) sheet.getCell(1, column).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9A825' } }
  sheet.columns.forEach((column, index) => { column.width = index === 2 || index === 6 ? 28 : 14 })
  for (let column = 5; column <= 49; column += 1) sheet.getColumn(column).numFmt = '#,##0.00;[Red]-#,##0.00'
  return workbook
}

export async function exportMceWorkbook(state: MceState, ideas: Idea[], year: number): Promise<void> {
  const workbook = await buildMceWorkbook(state, ideas, year)
  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `mce-${year}.xlsx`
  anchor.click()
  URL.revokeObjectURL(url)
}
