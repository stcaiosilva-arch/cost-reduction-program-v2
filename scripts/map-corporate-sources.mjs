import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import ExcelJS from 'exceljs'

const sources = [
  ['mce', String.raw`C:\Users\37110767\OneDrive - hyundai-brasil.com\Cost Reduction Program - PC\MCE\MCE_Outubro_2026ATUALIZADO.xlsx`],
  ['ideas', String.raw`C:\Users\37110767\OneDrive - hyundai-brasil.com\Cost Reduction Program - PC\MCE\SEP\PC Dept Cost Saving - Ideas list.xlsx`],
  ['sap', String.raw`C:\Users\37110767\Downloads\SAP COM OCN.xlsx`],
  ['bp', String.raw`C:\Users\37110767\OneDrive - hyundai-brasil.com\Cost Reduction Program - PC\BP 2026 1.xlsx`],
  ['ppl-su2b', String.raw`O:\Hyundai-Brasil\Production\Production Control\Specification Control\02. BOM\08. PPL Full List BY MODEL\06. SU2b FL\01. SU2b FL PPL - 27MY 115ps + SUAPE.xlsx`],
  ['ppl-br2', String.raw`O:\Hyundai-Brasil\Production\Production Control\Specification Control\02. BOM\08. PPL Full List BY MODEL\05. BR2 FL\2026\01. PPL BR2 - 27MY (Fevereiro 2026) v4.xlsx`],
  ['ppl-bc4b', String.raw`O:\Hyundai-Brasil\Production\Production Control\Specification Control\02. BOM\08. PPL Full List BY MODEL\07. BC4b\BC4b - 5DR&CUV PPL based on trim plan - V7_2026.07.03.xlsx`],
]
// Optional JSON object: { "mce": "C:/authorized-export.xlsx", ... }.
const overrides = process.argv[2] ? JSON.parse(await fs.readFile(process.argv[2], 'utf8')) : {}
for (const [id, sourcePath] of Object.entries(overrides)) {
  const source = sources.find(s => s[0] === id)
  if (!source || typeof sourcePath !== 'string' || !path.isAbsolute(sourcePath)) throw new Error(`Override inválido: ${id}`)
  source[1] = sourcePath
}
const root = path.resolve('data/corporate-sources')
await fs.mkdir(root, { recursive: true })
const manifest = { capturedAt: new Date().toISOString(), sources: [] }
function scalar(v) {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return v.toISOString()
  if (typeof v !== 'object') return v
  if ('formula' in v || 'sharedFormula' in v) return { formula: v.formula ?? v.sharedFormula, result: scalar(v.result) }
  if (v.richText) return v.richText.map(t => t.text).join('')
  return v.text ?? v.error ?? v
}
for (const [id, originalPath] of sources) {
  const entry = { id, originalPath, status: 'unavailable', sheets: [] }
  manifest.sources.push(entry)
  try {
    const dir = path.join(root, id)
    await fs.mkdir(dir, { recursive: true })
    const bytes = await fs.readFile(originalPath)
    entry.sha256 = crypto.createHash('sha256').update(bytes).digest('hex')
    entry.bytes = bytes.length
    entry.savedPath = path.join(dir, path.basename(originalPath))
    await fs.writeFile(entry.savedPath, bytes)
    entry.status = 'saved'
    entry.container = bytes.subarray(0, 8).toString('hex') === 'd0cf11e0a1b11ae1' ? 'OLE' : 'ZIP'
    if (entry.container === 'OLE' && bytes.toString('utf16le').includes('EncryptedPackage')) {
      entry.status = 'encrypted'
      entry.error = 'Contêiner Office criptografado: requer exportação legível pelo processo autorizado da empresa.'
      console.log(`${id}: original saved; encrypted Office container, mapping pending`)
      continue
    }
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(bytes)
    for (const sheet of workbook.worksheets) {
      const profile = { name: sheet.name, state: sheet.state, rowCount: sheet.rowCount, columnCount: sheet.columnCount, populatedRows: 0, formulaCount: 0, formulasWithoutResult: 0, merges: sheet.model.merges, preview: [] }
      const rows = []
      sheet.eachRow((row, rowNumber) => {
        const cells = []
        row.eachCell((cell, column) => {
          if (cell.value === null) return
          const value = scalar(cell.value)
          cells.push({ column, address: cell.address, value })
          if (cell.type === ExcelJS.ValueType.Formula) {
            profile.formulaCount++
            if (value.result === null) profile.formulasWithoutResult++
          }
        })
        if (!cells.length) return
        profile.populatedRows++
        rows.push(JSON.stringify({ row: rowNumber, cells }))
        if (profile.preview.length < 45) profile.preview.push({ row: rowNumber, cells: cells.slice(0, 100) })
      })
      profile.exportPath = path.join(dir, `${sheet.id}.jsonl`)
      await fs.writeFile(profile.exportPath, rows.join('\n') + '\n')
      entry.sheets.push(profile)
    }
    entry.status = 'mapped'
    console.log(`${id}: saved and mapped ${entry.sheets.length} sheets (${bytes.length} bytes)`)
  } catch (error) {
    entry.error = error.message
    console.log(`${id}: ${entry.status}: ${error.message}`)
  } finally {
    await fs.writeFile(path.join(root, 'manifest.json'), JSON.stringify(manifest, null, 2))
  }
}
