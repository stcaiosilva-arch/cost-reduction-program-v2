import { extraDimensions, volumeDimensions, type BusinessPlanEntry, type PartVolumeVehicleConfig, type VolumeAttributes } from '../../types/part-volume'
import { isUnknown } from './normalizer'

// Candidate matching is permissive only to expose missing information; resolution is strict.
export function matchApplicationToBusinessPlan(config: VolumeAttributes, entry: VolumeAttributes): boolean {
  return [...volumeDimensions, ...extraDimensions].every(d => {
    const source = config[d] ?? 'EMPTY', target = entry[d] ?? 'EMPTY'
    return source === 'ANY' || isUnknown(source) || isUnknown(target) || target === 'ANY' || source === target
  })
}
export function missingGranularity(config: PartVolumeVehicleConfig, entry: BusinessPlanEntry) {
  return [...volumeDimensions, ...extraDimensions].filter(d => {
    const source = config[d] ?? 'EMPTY', target = entry[d] ?? 'EMPTY'
    return source !== 'ANY' && !isUnknown(source) && (isUnknown(target) || target === 'ANY')
  })
}

export function createConfigMatcher(configurations:PartVolumeVehicleConfig[]) {
  const indexes=new Map(volumeDimensions.map(d=>[d,new Map<string,Set<string>>()]))
  const byId=new Map(configurations.map(c=>[c.id,c]))
  for(const c of configurations) for(const d of volumeDimensions) {
    const index=indexes.get(d)!,value=isUnknown(c[d])?'UNKNOWN':c[d], ids=index.get(value)??new Set<string>()
    ids.add(c.id);index.set(value,ids)
  }
  return (entry:VolumeAttributes)=>{
    const candidates:Set<string>[]=[]
    for(const d of volumeDimensions) {
      if(isUnknown(entry[d])||entry[d]==='ANY')continue
      const index=indexes.get(d)!, ids=new Set<string>()
      for(const value of [entry[d],'ANY','UNKNOWN']) for(const id of index.get(value)??[])ids.add(id)
      candidates.push(ids)
    }
    candidates.sort((a,b)=>a.size-b.size)
    const ids=candidates[0]??new Set(byId.keys())
    return [...ids].filter(id=>candidates.every(set=>set.has(id))).map(id=>byId.get(id)!).filter(c=>matchApplicationToBusinessPlan(c,entry))
  }
}
