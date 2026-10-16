import 'fake-indexeddb/auto'
import { beforeEach,describe,it,expect } from 'vitest'
import { localDb } from '../lib/database/localDb'
import { MockDataRepository } from './mock.repository'
import { partVolumeDemo } from '../mocks/part-volume'
import { calculatePartAnnualVolume } from '../lib/part-volume/calculations'
import { hasPermission } from '../lib/permissions'
beforeEach(async()=>{await Promise.all([localDb.volumeImports.clear(),localDb.volumeParts.clear(),localDb.volumeConfigs.clear(),localDb.volumeApplications.clear(),localDb.volumeBusinessPlan.clear(),localDb.volumeRules.clear()])})
describe('part volume through existing mock DataRepository',()=>{
  it('persists demo sources and searches exact PN, spaces and descriptions',async()=>{
    const repo=new MockDataRepository();expect((await repo.searchPartVolumeParts('2827007BE0'))[0].partNumber).toBe('28270 07BE0')
    expect(await repo.searchPartVolumeParts('INTERCOOLER')).toHaveLength(1)
    const data=await new MockDataRepository().getPartVolumeData('28270 07BE0',2026)
    expect(calculatePartAnnualVolume(data,2026).annualPartVolume).toBe(13214)
  })
  it('publishes complete versions, keeps history, computes preview and is idempotent',async()=>{
    const repo=new MockDataRepository();await repo.getPartVolumeCatalog()
    const data=partVolumeDemo()[0];data.job={...data.job,id:crypto.randomUUID(),fileHash:'new',coverageComplete:false}
    for(const row of [...data.parts,...data.configurations,...data.applications])row.sourceImportId=data.job.id
    data.applications.forEach(a=>a.quantityPerVehicle=2)
    expect(await repo.previewPartVolumeImport(data)).toEqual({inserts:0,updates:1})
    const first=await repo.importPartVolume(data),retry=structuredClone(data);retry.job.id=crypto.randomUUID()
    for(const row of [...retry.parts,...retry.configurations,...retry.applications])row.sourceImportId=retry.job.id
    const second=await repo.importPartVolume(retry)
    expect(second.id).toBe(first.id);expect(await localDb.volumeImports.count()).toBe(3)
    expect(calculatePartAnnualVolume(await new MockDataRepository().getPartVolumeData('28270 07BE0',2026),2026).annualPartVolume).toBe(26428)
  })
  it('atomically rejects invalid import and persists rules across repository instances',async()=>{
    const repo=new MockDataRepository();await repo.getPartVolumeCatalog();const data=partVolumeDemo()[0];data.applications[0].quantityPerVehicle=-1
    await expect(repo.importPartVolume(data)).rejects.toThrow('inválida');expect(await localDb.volumeImports.count()).toBe(2)
    const rule={id:crypto.randomUUID(),kind:'alias' as const,dimension:'transmission' as const,sourceValue:'6AT',targetValue:'7DCT',normalizedValue:'AUTOMATIC',share:null,active:true,priority:1,notes:'Validated by PC',updatedAt:''}
    await repo.savePartVolumeMapping(rule);expect((await new MockDataRepository().getPartVolumeCatalog()).rules[0]).toMatchObject({...rule,updatedAt:expect.any(String)})
  })
  it('viewer only reads; squad roles cannot access',()=>{
    expect(hasPermission('VIEWER','partVolume.view')).toBe(true);expect(hasPermission('VIEWER','partVolume.importPpl')).toBe(false)
    expect(hasPermission('SQUAD_LEADER','partVolume.view')).toBe(false);expect(hasPermission('PRODUCTION_CONTROL','partVolume.manageRules')).toBe(true)
  })
})
