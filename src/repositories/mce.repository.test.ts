import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { localDb } from '../lib/database/localDb'
import { emptyImportPayload } from '../lib/import/localImport'
import type { Profile } from '../types/domain'
import type { MceConfiguration, MceSaveMonthRequest } from '../types/mce'
import { LocalMceRepository } from './mce.repository'

const actor: Profile = { id: 'manager', name: 'Manager', email: 'manager@example.com', role: 'PRODUCTION_CONTROL', department: 'PC', active: true }
const base: MceConfiguration = {
  ideaId: 'idea-1', method: 'volume', annualSaving: 1200, annualVolume: 120,
  epiDate: '2026-02-10', bpYear: 2026, monthlyVolumes: Array(12).fill(10), monthlyValues: Array(12).fill(0),
  mismatchReason: '', notes: '',
}

describe('LocalMceRepository', () => {
  const repository = new LocalMceRepository()
  beforeEach(async () => {
    await localDb.open()
    await localDb.transaction('rw', localDb.tables, async () => Promise.all(localDb.tables.map((table) => table.clear())))
    await localDb.ideas.put({ id: 'idea-1', mbiId:'MBI-1-2026-0001' } as never)
  })

  it('creates a 13-month cutoff-10 forecast with informational carry-over', async () => {
    await repository.configure(base, actor)
    const state = await repository.load()
    expect(state.forecasts).toHaveLength(13)
    expect(state.forecasts[0]).toMatchObject({ month: '2026-02-01', planned: 100, carryOver: 0, savingPerUnit: 10 })
    expect(state.forecasts.at(-1)).toMatchObject({ month: '2027-02-01', planned: 100, carryOver: 100 })
    expect(state.events[0]).toMatchObject({ action:'configuration_saved', reason:'', payload:{ before:null, after:base } })
  })

  it('closes atomically, accepts an exact retry, rejects changes, and reopens with revision', async () => {
    await repository.configure(base, actor)
    const revision = (await localDb.mceClosures.get('2026-02-01'))!.revision
    const request: MceSaveMonthRequest = { month: '2026-02-01', expectedRevision: revision, close: true, entries: [{ ideaId:'idea-1', volume:8, directValue:null, resolution:'entered', overrideValue:null, reason:'', notes:'' }] }
    await repository.saveMonth(request, actor)
    await expect(repository.saveMonth(request, actor)).resolves.toBeUndefined()
    await expect(repository.saveMonth({ ...request, entries:[{ ...request.entries[0], volume:9 }] }, actor)).rejects.toThrow(/fechado/)
    const closed = (await repository.load()).closures.find((row) => row.month === request.month)!
    await repository.reopen(request.month, 'Correção do volume', closed.revision, actor)
    expect((await localDb.mceClosures.get(request.month))?.status).toBe('draft')
  })

  it('requires every eligible row on close and preserves a closed forecast on reconfiguration', async () => {
    await repository.configure(base, actor)
    const revision = (await localDb.mceClosures.get('2026-02-01'))!.revision
    await expect(repository.saveMonth({ month:'2026-02-01', entries:[], close:true, expectedRevision:revision }, actor)).rejects.toThrow(/Todas as ideias/)
    await repository.saveMonth({ month:'2026-02-01', entries:[{ ideaId:'idea-1', volume:8, directValue:null, resolution:'entered', overrideValue:null, reason:'', notes:'' }], close:true, expectedRevision:revision }, actor)
    await repository.configure({ ...base, annualSaving:2400 }, actor)
    expect(await localDb.mceForecasts.get(['idea-1','2026-02-01'])).toMatchObject({ planned:100, savingPerUnit:10 })
    expect(await localDb.mceForecasts.get(['idea-1','2026-03-01'])).toMatchObject({ planned:200, savingPerUnit:20 })
  })

  it('shows legacy values but requires an explicit configuration before closing them', async () => {
    const payload = emptyImportPayload()
    payload.forecasts.push({ idea_mbi_id:'MBI-1-2026-0001', reference_month:'2028-01-01', forecast_value:80, carry_over_value:20 })
    payload.actuals.push({ idea_mbi_id:'MBI-1-2026-0001', reference_month:'2028-01-01', actual_value:75 })
    await localDb.importState.put({ id:'latest', payload })
    expect((await repository.load()).forecasts).toContainEqual(expect.objectContaining({ month:'2028-01-01', planned:100, basis:null }))
    await expect(repository.saveMonth({ month:'2028-01-01',entries:[],close:true,expectedRevision:0 },actor)).rejects.toThrow(/legados sem base/)
    await repository.configure({ ...base, epiDate:'2028-01-10' },actor)
    const configured = await repository.load()
    expect(configured.forecasts.filter((row) => row.ideaId==='idea-1' && row.month==='2028-01-01')).toHaveLength(1)
    expect(configured.actuals.some((row) => row.ideaId==='idea-1' && row.month==='2028-01-01')).toBe(false)
  })

  it('rejects a unit rate that cannot fit NUMERIC(15,6)', async () => {
    await expect(repository.configure({ ...base, annualSaving:999_999_999_999.99, annualVolume:1, monthlyVolumes:[1,0,0,0,0,0,0,0,0,0,0,0], mismatchReason:'' },actor)).rejects.toThrow(/saving por carro/)
  })

  it('rejects an empty close and invalid optimistic revisions', async () => {
    await expect(repository.saveMonth({ month:'2039-01-01',entries:[],close:true,expectedRevision:0 },actor)).rejects.toThrow(/ideias elegíveis/)
    await expect(repository.saveMonth({ month:'2039-01-01',entries:[],close:false,expectedRevision:Number.NaN },actor)).rejects.toThrow(/revisão esperada/)
  })
})
