import { localDb } from '../lib/database/localDb'
import { partVolumeDemo } from '../mocks/part-volume'
import { buildBusinessPlanMatchKey,normalizeAttributes,normalizePartNumber, normalizeValue } from '../lib/part-volume/normalizer'
import { validateMapping, validatePayload } from '../lib/part-volume/validation'
import type { PartVolumeRepository } from './contracts'
import type { PartVolumeImportPayload, PartVolumeMappingRule } from '../types/part-volume'

export class LocalPartVolumeRepository implements PartVolumeRepository {
  private async ensureVolumeDemo() {
    await localDb.transaction('rw',[localDb.volumeImports,localDb.volumeParts,localDb.volumeConfigs,localDb.volumeApplications,localDb.volumeBusinessPlan],async()=>{
      if(await localDb.volumeImports.count())return
      for(const data of partVolumeDemo()) await this.write(data)
    })
  }
  private async write(payload:PartVolumeImportPayload) {
    await localDb.volumeImports.put(payload.job)
    await localDb.volumeParts.bulkPut(payload.parts)
    await localDb.volumeConfigs.bulkPut(payload.configurations)
    await localDb.volumeApplications.bulkPut(payload.applications)
    await localDb.volumeBusinessPlan.bulkPut(payload.businessPlan)
  }
  async getPartVolumeCatalog() {
    await this.ensureVolumeDemo()
    const imports=await localDb.volumeImports.orderBy('importedAt').reverse().toArray()
    return {years:[...new Set(imports.filter(j=>j.kind==='bp').map(j=>j.year!))].sort((a,b)=>b-a),rules:await localDb.volumeRules.toArray(),imports}
  }
  async searchPartVolumeParts(query:string) {
    const {imports}=await this.getPartVolumeCatalog(), job=imports.find(j=>j.kind==='ppl')
    if(!job || !query.trim())return []
    const original=normalizeValue(query), key=normalizePartNumber(query)
    const exact=await localDb.volumeParts.where('searchKey').equals(key).and(p=>p.sourceImportId===job.id).toArray()
    const parts=exact.length?exact:await localDb.volumeParts.where('sourceImportId').equals(job.id)
      .filter(p=>p.searchKey.includes(key)||normalizeValue(p.partName).includes(original)).limit(20).toArray()
    return parts
      .sort((a,b)=>Number(b.partNumber===query)-Number(a.partNumber===query)||Number(b.searchKey===key)-Number(a.searchKey===key)||a.partNumber.localeCompare(b.partNumber)).slice(0,20)
  }
  async getPartVolumeData(partId:string,year:number) {
    const {imports,rules}=await this.getPartVolumeCatalog(), ppl=imports.find(j=>j.kind==='ppl'), bp=imports.find(j=>j.kind==='bp'&&j.year===year)
    if(!ppl)throw new Error('Importe uma PPL antes de calcular.')
    const part=await localDb.volumeParts.get([ppl.id,partId]);if(!part)throw new Error('Part Number não encontrado na PPL atual.')
    return {part,rules,imports:[ppl,...(bp?[bp]:[])],configurations:await localDb.volumeConfigs.where('sourceImportId').equals(ppl.id).toArray(),
      applications:await localDb.volumeApplications.where('[sourceImportId+partId]').equals([ppl.id,partId]).toArray(),
      businessPlan:bp?await localDb.volumeBusinessPlan.where('sourceImportId').equals(bp.id).toArray():[]}
  }
  async importPartVolume(payload:PartVolumeImportPayload) {
    const validated=validatePayload(payload);if(validated.errors.length)throw new Error(validated.errors.join('\n'))
    return localDb.transaction('rw',[localDb.volumeImports,localDb.volumeParts,localDb.volumeConfigs,localDb.volumeApplications,localDb.volumeBusinessPlan],async()=>{
      const existing=await localDb.volumeImports.where('fileHash').equals(payload.job.fileHash).first()
      if(existing)return existing
      const next={...payload,job:{...payload.job,importedAt:new Date().toISOString()}}
      await this.write(next);return next.job
    })
  }
  async previewPartVolumeImport(payload:PartVolumeImportPayload) {
    const {imports}=await this.getPartVolumeCatalog(), current=imports.find(j=>j.kind===payload.job.kind&&(j.kind==='ppl'||j.year===payload.job.year))
    const incoming=payload.job.kind==='ppl'?payload.parts:payload.businessPlan
    const existing=current ? await (payload.job.kind==='ppl'?localDb.volumeParts:localDb.volumeBusinessPlan).where('sourceImportId').equals(current.id).toArray():[]
    const key=(r:typeof incoming[number])=>'rowKind' in r ? `${r.year}|${r.rowKind}|${buildBusinessPlanMatchKey(normalizeAttributes(r,[]))}` : r.id
    const keys=new Set(existing.map(key)), updates=incoming.filter(r=>keys.has(key(r))).length
    return {inserts:incoming.length-updates,updates}
  }
  async savePartVolumeMapping(rule:PartVolumeMappingRule) {validateMapping(rule);await localDb.volumeRules.put({...rule,updatedAt:new Date().toISOString()})}
}
