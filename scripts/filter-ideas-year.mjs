import fs from 'node:fs/promises'
import path from 'node:path'

const year = Number(process.argv[2] ?? 2026)
if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error('Informe um ano entre 2000 e 2100.')
const root = path.resolve('data/corporate-sources/ideas')
const prepared = JSON.parse(await fs.readFile(path.join(root, 'ideas.normalized.json'), 'utf8'))
const records = prepared.records.filter(record => String(record.year ?? '').trim() === String(year))
const countBy = field => Object.fromEntries([...new Set(records.map(r => String(r[field] ?? '').trim().toUpperCase() || '(AUSENTE)'))].sort().map(value => [value, records.filter(r => (String(r[field] ?? '').trim().toUpperCase() || '(AUSENTE)') === value).length]))
const mbiRows = new Map()
const priorRegistrationRows = []
for (const record of records) {
  const mbi = String(record.mbiId ?? '').trim()
  if (/^MBI-\d{1,2}-\d{4}-\d{4}$/.test(mbi)) {
    mbiRows.set(mbi, [...(mbiRows.get(mbi) ?? []), record.source.row])
    const mbiYear = Number(mbi.split('-')[2])
    if (mbiYear !== year) priorRegistrationRows.push({ row: record.source.row, mbiId: mbi, lastStatusUpdateYear: record.year, mbiYear })
  }
}
const report = {
  generatedAt: new Date().toISOString(), sourceHash: prepared.sourceHash,
  selection: { sheet: 'COST SAVING IDEAS (ALL)', column: 'Q', field: 'Year', meaning: 'year of last status update', confirmedBy: 'user', equals: year, includesAllStatuses: true, missingYearPolicy: 'excluded; retained in original preparation', appDatabaseChanged: false },
  sourceRecords: prepared.records.length, selectedRecords: records.length, excludedRecords: prepared.records.length - records.length,
  statuses: countBy('liStatus'), categories: countBy('category'), squads: countBy('squad'),
  validDistinctMbiCount: mbiRows.size,
  missingOrNonCanonicalMbi: records.filter(r => !/^MBI-(?:[1-9]|1[0-2])-\d{4}-(?!0000)\d{4}$/.test(String(r.mbiId ?? '').trim())).map(r => r.source.row),
  repeatedMbiGroups: [...mbiRows].filter(([, rows]) => rows.length > 1).map(([mbiId, rows]) => ({ mbiId, rows })),
  priorRegistrationRows,
  missingPn: records.filter(r => !r.partNumbers.length).length,
  multiplePn: records.filter(r => r.partNumbers.length > 1).length,
  missingAnnualSaving: records.filter(r => r.monthlyPlannedSavingBRL === null).length,
  note: 'Counts refer to source rows. Repeated MBI and savings must be reconciled before aggregation/import; no authoritative total saving is calculated.'
}
await fs.writeFile(path.join(root, `ideas.${year}.json`), JSON.stringify({ generatedAt: report.generatedAt, sourceHash: prepared.sourceHash, selection: report.selection, automaticAppImport: false, records }, null, 2))
await fs.writeFile(path.join(root, `quality.${year}.json`), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
