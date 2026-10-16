import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { mockSnapshot } from '../../mocks/data'
import type { ImportJob } from '../../types/domain'
import type { MceConfiguration } from '../../types/mce'
import { emptyImportPayload } from '../import/localImport'
import { generateForecasts } from '../mce/calculations'
import { localDb, persistLocalImport } from './localDb'

const snapshot = structuredClone(mockSnapshot)
const idea = snapshot.ideas[0]
idea.mbiId = 'MCE-IMPORT-1'
const job: ImportJob = { id: 'job-1', fileName: 'BP.xlsx', fileHash: 'hash', status: 'completed', totalRows: 1, insertedRows: 1, updatedRows: 0, warningCount: 0, createdByName: 'Admin', createdAt: '2026-09-25T12:00:00Z' }
const config: MceConfiguration = { ideaId: idea.id, method: 'volume', annualSaving: 1200, annualVolume: 120, epiDate: '2026-09-10', bpYear: 2026, monthlyVolumes: Array(12).fill(10), monthlyValues: Array(12).fill(0), mismatchReason: '', notes: '' }
const imported = () => {
  const payload = emptyImportPayload()
  payload.forecasts.push({ idea_mbi_id: idea.mbiId!, reference_month: '2026-09-01', forecast_value: 100, carry_over_value: 0 })
  return payload
}

describe('MCE protections during local Excel import', () => {
  beforeEach(async () => {
    await localDb.open()
    await localDb.transaction('rw', localDb.tables, async () => Promise.all(localDb.tables.map(table => table.clear())))
  })

  it('rejects any changed financial row in a closed month atomically', async () => {
    await localDb.mceClosures.put({ month: '2026-09-01', status: 'closed', revision: 2, closedAt: job.createdAt, closedBy: 'admin', updatedAt: job.createdAt })
    await expect(persistLocalImport(snapshot, imported(), job)).rejects.toThrow(/fechada/)
    expect(await localDb.importJobs.count()).toBe(0)
    expect(await localDb.importState.count()).toBe(0)
    expect((await localDb.mceClosures.get('2026-09-01'))?.revision).toBe(2)
  })

  it('allows identical legacy rows in a closed month without changing snapshots', async () => {
    await localDb.importState.put({ id: 'latest', payload: imported() })
    await localDb.mceClosures.put({ month: '2026-09-01', status: 'closed', revision: 2, closedAt: job.createdAt, closedBy: 'admin', updatedAt: job.createdAt })
    await persistLocalImport(snapshot, imported(), job)
    expect(await localDb.importJobs.count()).toBe(1)
    expect((await localDb.mceClosures.get('2026-09-01'))?.revision).toBe(2)
  })

  it('requires MCE assistants to change managed monthly calculations', async () => {
    await localDb.mceForecasts.bulkPut(generateForecasts(config))
    await expect(persistLocalImport(snapshot, imported(), job)).rejects.toThrow(/snapshots MCE/)
    expect((await localDb.mceForecasts.get([idea.id, '2026-09-01']))?.planned).toBe(100)
  })

  it('invalidates stale closing revisions after an open legacy import', async () => {
    await localDb.mceClosures.put({ month: '2026-09-01', status: 'draft', revision: 3, closedAt: null, closedBy: null, updatedAt: job.createdAt })
    await persistLocalImport(snapshot, imported(), job)
    expect((await localDb.mceClosures.get('2026-09-01'))?.revision).toBe(4)
    expect((await localDb.mceEvents.toArray())[0].action).toBe('imported')
  })

  it('does not allow import to orphan financial references', async () => {
    await localDb.mceConfigurations.put(config)
    await expect(persistLocalImport({ ...snapshot, ideas: [] }, emptyImportPayload(), job)).rejects.toThrow(/IDs/)
    expect(await localDb.mceConfigurations.count()).toBe(1)
  })
})
