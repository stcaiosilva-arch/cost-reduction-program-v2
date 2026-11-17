import fs from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve('data/corporate-sources')
const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'))
const source = manifest.sources.find(s => s.id === 'ideas' && s.status === 'mapped')
if (!source) throw new Error('Execute map-corporate-sources.mjs primeiro.')
const sheet = source.sheets.find(s => s.name === 'COST SAVING IDEAS (ALL)')
if (!sheet) throw new Error('Aba COST SAVING IDEAS (ALL) ausente.')
const rows = (await fs.readFile(sheet.exportPath, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
const val = value => value && typeof value === 'object' && 'formula' in value ? value.result : value
const text = value => String(val(value) ?? '').trim()
const available = value => !['', '-', 'TBD', 'N/A'].includes(text(value).toUpperCase())
const fields = { department: 1, type: 2, tdcType: 3, number: 4, mbiId: 5, kdSystem: 6, squad: 7, responsible: 8, title: 9, description: 10, partNumbersRaw: 11, modelRaw: 12, category: 13, liStatus: 14, pcStatus: 15, ideaEpiDate: 16, year: 17, month: 18, epiDate: 19, eoId: 20, ecrId: 21, annualSavingBRL: 22, monthlySavingBRLSource: 23, annualSavingUSDSource: 24, monthlySavingUSDSource: 25, remarks: 26, rejectionComment: 27, categorization: 28 }
const records = []
const stats = { records: 0, years: {}, statuses: {}, categories: {}, missingMbi: 0, invalidMbi: 0, duplicateMbi: [], missingPn: 0, multiPn: 0, ambiguousPn: 0, missingAnnualSaving: 0, formulaErrors: [], missingFormulaResults: 0 }
const mbiRows = new Map()
for (const row of rows.filter(r => r.row > 1)) {
  const cells = new Map(row.cells.map(c => [c.column, c.value]))
  if (!available(cells.get(9))) continue
  const record = Object.fromEntries(Object.entries(fields).map(([key, column]) => [key, val(cells.get(column)) ?? null]))
  record.source = { sourceId: 'ideas', sha256: source.sha256, sheet: sheet.name, row: row.row }
  record.issues = []
  const raw = text(record.partNumbersRaw)
  // Preserve spacing inside each PN. Only explicit separators are safe boundaries.
  record.partNumbers = available(raw) ? [...new Set(raw.split(/[\n\r|;,]+/).map(s => s.trim()).filter(Boolean))] : []
  record.partNumberSearchKeys = record.partNumbers.map(pn => pn.toUpperCase().replace(/[\s-]/g, ''))
  if (record.partNumbers.some(pn => !/^[A-Z0-9]+(?:[ -][A-Z0-9]+)?$/i.test(pn) || pn.replace(/[ -]/g, '').length !== 10)) {
    record.issues.push('PN fora do formato usual de 10 caracteres; revisar sem descartar o original.')
    stats.ambiguousPn++
  }
  if (!record.partNumbers.length) { stats.missingPn++; record.issues.push('PN ausente.') }
  if (record.partNumbers.length > 1) stats.multiPn++
  const annual = record.annualSavingBRL
  record.monthlyPlannedSavingBRL = typeof annual === 'number' && Number.isFinite(annual) ? annual / 12 : null
  if (record.monthlyPlannedSavingBRL === null) { stats.missingAnnualSaving++; record.issues.push('Annual saving numérico ausente.') }
  if (!available(record.mbiId)) { stats.missingMbi++; record.issues.push('MBI ausente; usar referência da linha, sem criar MBI fictício.') }
  else {
    const key = text(record.mbiId)
    if (!/^MBI-(?:[1-9]|1[0-2])-\d{4}-(?!0000)\d{4}$/.test(key)) {
      stats.invalidMbi++
      record.issues.push('MBI fora do formato canônico do app; revisão necessária.')
    }
    mbiRows.set(key, [...(mbiRows.get(key) ?? []), row.row])
  }
  for (const [key, value] of [['years', record.year], ['statuses', record.liStatus], ['categories', record.category]]) {
    const label = text(value) || '(ausente)'
    stats[key][label] = (stats[key][label] ?? 0) + 1
  }
  for (const cell of row.cells) {
    if (cell.value && typeof cell.value === 'object' && 'formula' in cell.value && cell.value.result === null) stats.missingFormulaResults++
    if (typeof val(cell.value) === 'string' && /^#(REF!|DIV\/0!|VALUE!|N\/A|NAME\?|NUM!|SPILL!)/.test(val(cell.value))) stats.formulaErrors.push(cell.address)
  }
  records.push(record)
}
stats.records = records.length
stats.duplicateMbi = [...mbiRows].filter(([, rows]) => rows.length > 1).map(([mbiId, rows]) => ({ mbiId, rows }))
await fs.writeFile(path.join(root, 'ideas', 'ideas.normalized.json'), JSON.stringify({ generatedAt: new Date().toISOString(), sourceHash: source.sha256, automaticAppImport: false, records }, null, 2))
await fs.writeFile(path.join(root, 'ideas', 'quality.json'), JSON.stringify(stats, null, 2))
console.log(JSON.stringify(stats, null, 2))
