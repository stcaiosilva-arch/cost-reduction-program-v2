import { describe,it,expect } from 'vitest'
import { partVolumeDemo,demoVolumeAttributes } from '../../mocks/part-volume'
import type { PartVolumeData,PartVolumeMappingRule } from '../../types/part-volume'
import { calculatePartAnnualVolume as calculate } from './calculations'
import { normalizePartNumber } from './normalizer'
function fixture():PartVolumeData {
  const [ppl,bp]=partVolumeDemo()
  return {part:ppl.parts[0],configurations:ppl.configurations,applications:ppl.applications,businessPlan:bp.businessPlan,imports:[ppl.job,bp.job],rules:[]}
}
describe('Part annual demand, matching and provenance',()=>{
  it('one exact application',()=>{const d=fixture();d.applications=d.applications.slice(0,1);expect(calculate(d,2026)).toMatchObject({annualPartVolume:11467,confidence:'EXACT'})})
  it('reference: two combinations = 13214, preserving source PN',()=>{expect(calculate(fixture(),2026)).toMatchObject({annualPartVolume:13214,confidence:'EXACT',part:{partNumber:'28270 07BE0'}});expect(normalizePartNumber('28270 07BE0')).toBe('2827007BE0')})
  it.each([[2,26428],[6,79284]])('quantity %i multiplies the BP once',(qty,total)=>{const d=fixture();d.applications.forEach(a=>a.quantityPerVehicle=qty);expect(calculate(d,2026).annualPartVolume).toBe(total)})
  it('multiple trims covering the entire declared PPL universe do not multiply BP',()=>{
    const d=fixture();d.configurations=['Comfort','Limited','Platinum'].map((trim,i)=>({...demoVolumeAttributes,id:String(i),label:trim,trim,sourceImportId:d.part.sourceImportId}))
    d.applications=d.configurations.map(c=>({...d.applications[0],id:c.id,vehicleConfigurationId:c.id}))
    const r=calculate(d,2026);expect(r.annualPartVolume).toBe(11467);expect(r.confidence).toBe('AGGREGATED');expect(r.matches).toHaveLength(1)
  })
  it('trim subset unresolved, even if no other trims are imported without complete coverage attestation',()=>{
    const d=fixture();d.imports[0].coverageComplete=false;d.configurations[0].trim='Platinum';d.applications=d.applications.slice(0,1)
    expect(calculate(d,2026)).toMatchObject({annualPartVolume:null,confidence:'UNRESOLVED'})
  })
  it('a partial trim among full configurations is unresolved',()=>{
    const d=fixture();d.configurations[0].trim='Platinum';d.configurations.push({...d.configurations[0],id:'comfort',trim:'Comfort'})
    d.applications=d.applications.slice(0,1);expect(calculate(d,2026).confidence).toBe('UNRESOLVED')
  })
  it('no BP match never produces zero',()=>{const d=fixture();d.businessPlan=[];expect(calculate(d,2026)).toMatchObject({annualPartVolume:null,confidence:'NO_MATCH'})})
  it('zero BP is valid',()=>{const d=fixture();d.configurations[0].market='EXP';d.configurations[0].transmission='6MT';d.applications=d.applications.slice(0,1);expect(calculate(d,2026)).toMatchObject({annualPartVolume:0,confidence:'EXACT',monthlyPartVolume:Array(12).fill(0)})})
  it('explicit ANY covers all BC4b = 35900 and excludes TOTAL / SU2b',()=>{
    const d=fixture();d.configurations=[{...demoVolumeAttributes,id:'all',label:'All BC4b',market:'ANY',body:'ANY',engine:'ANY',transmission:'ANY',sourceImportId:d.part.sourceImportId}]
    d.applications=[{...d.applications[0],vehicleConfigurationId:'all'}]
    d.businessPlan.push({...d.businessPlan[0],id:'total',rowKind:'TOTAL',annualVolume:35900,monthlyVolumes:[35900,...Array(11).fill(0)]})
    expect(calculate(d,2026).annualPartVolume).toBe(35900)
  })
  it('UNKNOWN / EMPTY are not ANY and NOT_APPLICABLE remains concrete',()=>{
    for(const value of ['UNKNOWN','EMPTY','']) {const d=fixture();d.configurations[0].transmission=value;expect(calculate(d,2026).annualPartVolume).toBeNull()}
    const d=fixture();d.configurations[0].transmission='NOT_APPLICABLE';d.applications=d.applications.slice(0,1);expect(calculate(d,2026).confidence).toBe('NO_MATCH')
  })
  it('transmission classes require configured aliases, independent of model',()=>{
    const d=fixture();const rule:PartVolumeMappingRule={id:'rule',kind:'alias',dimension:'transmission',sourceValue:'AUTOMATIC',normalizedValue:'AUTOMATIC',targetValue:'6AT',share:null,active:true,priority:1,notes:'Approved equivalence',updatedAt:'2026-01-01'}
    d.rules=[rule];d.configurations=[{...demoVolumeAttributes,id:'automatic',label:'Automatic',model:'ANY',market:'ANY',body:'ANY',engine:'ANY',transmission:'AUTOMATIC',sourceImportId:d.part.sourceImportId}];d.applications=[{...d.applications[0],vehicleConfigurationId:'automatic'}]
    expect(calculate(d,2026).annualPartVolume).toBe(13214+66011);expect(calculate(d,2026).rulesUsed).toEqual([rule])
  })
  it('monthly demand sums to annual, monthly sum wins over divergent source TOTAL',()=>{
    const d=fixture();d.businessPlan[1].annualVolume=11468
    const r=calculate(d,2026);expect(r.monthlyPartVolume.reduce<number>((s,v)=>s+v!,0)).toBe(r.annualPartVolume);expect(r.warnings.join()).toContain('difere')
  })
  it('automatic class includes distinct 6AT, 7DCT and CVT BP rows without treating them as duplicates',()=>{
    const d=fixture();d.applications=d.applications.slice(0,1);d.configurations[0].transmission='AUTOMATIC'
    d.rules=['6AT','7DCT','CVT'].map((target,i)=>({id:String(i),kind:'alias' as const,dimension:'transmission' as const,sourceValue:'AUTOMATIC',normalizedValue:'AUTOMATIC',targetValue:target,share:null,active:true,priority:0,notes:'PC approved class',updatedAt:'2026'}))
    d.businessPlan.push({...d.businessPlan[1],id:'dct',transmission:'7DCT',annualVolume:20,monthlyVolumes:[20,...Array(11).fill(0)]},
      {...d.businessPlan[1],id:'cvt',transmission:'CVT',annualVolume:30,monthlyVolumes:[30,...Array(11).fill(0)]})
    expect(calculate(d,2026).annualPartVolume).toBe(11467+20+30);expect(calculate(d,2026).matches).toHaveLength(3)
  })
  it('conflicting aliases at equal priority never arbitrarily resolve missing data',()=>{
    const d=fixture();d.rules=['AUTOMATIC','MANUAL'].map((value,i)=>({id:String(i),kind:'alias' as const,dimension:'transmission' as const,sourceValue:'6AT',normalizedValue:value,targetValue:'',share:null,active:true,priority:0,notes:'Conflict',updatedAt:'2026'}))
    expect(calculate(d,2026).annualPartVolume).toBeNull();expect(calculate(d,2026).normalizationLog.join()).toContain('conflito')
  })
  it('duplicate BP match is ambiguous instead of silently summing duplicate details',()=>{const d=fixture();d.businessPlan.push({...d.businessPlan[1],id:'dup'});expect(calculate(d,2026)).toMatchObject({annualPartVolume:null,confidence:'AMBIGUOUS'})})
  it('conflicting quantities across same BP match are ambiguous',()=>{
    const d=fixture();d.configurations.push({...d.configurations[0],id:'other'});d.applications.push({...d.applications[0],id:'other-app',vehicleConfigurationId:'other',quantityPerVehicle:2})
    expect(calculate(d,2026)).toMatchObject({annualPartVolume:null,confidence:'AMBIGUOUS'})
  })
  it('documented trim share is ESTIMATED, and disabled share restores unresolved',()=>{
    const d=fixture();d.configurations[0].trim='Platinum';d.imports[0].coverageComplete=false;d.applications=d.applications.slice(0,1)
    d.rules=[{id:'share',kind:'share',dimension:'trim',sourceValue:'Platinum',normalizedValue:'',targetValue:'',share:.2,active:true,priority:1,notes:'BP trim assumption 20%, owner PC',updatedAt:'2026'}]
    expect(calculate(d,2026)).toMatchObject({annualPartVolume:11467*.2,confidence:'ESTIMATED',matches:[expect.objectContaining({shareFactor:.2})]});expect(calculate(d,2026).assumptions[0]).toContain('20%')
    d.rules[0].active=false;expect(calculate(d,2026).annualPartVolume).toBeNull()
  })
  it('no PPL applications is distinguished from zero',()=>{const d=fixture();d.applications=[];expect(calculate(d,2026)).toMatchObject({annualPartVolume:null,warnings:['Part Number sem aplicação PPL.']})})
  it('conflicting share assumptions never arbitrarily pick a distribution',()=>{
    const d=fixture();d.configurations[0].trim='Platinum';d.imports[0].coverageComplete=false;d.applications=d.applications.slice(0,1)
    d.rules=[.2,.3].map((share,i)=>({id:String(i),kind:'share' as const,dimension:'trim' as const,sourceValue:'Platinum',normalizedValue:'',targetValue:'',share,active:true,priority:0,notes:'Conflicting versions',updatedAt:'2026'}))
    expect(calculate(d,2026)).toMatchObject({annualPartVolume:null,confidence:'AMBIGUOUS'})
  })
  it('annual-only BP is valid but monthly values remain missing',()=>{const d=fixture();d.businessPlan.forEach(e=>e.monthlyVolumes=Array(12).fill(null));expect(calculate(d,2026)).toMatchObject({annualPartVolume:13214,monthlyPartVolume:Array(12).fill(null)})})
  it('BP specifies trim but unknown PPL trim is unresolved, not a wildcard',()=>{
    const d=fixture();d.applications=d.applications.slice(0,1);d.businessPlan[1].trim='Platinum'
    expect(calculate(d,2026)).toMatchObject({annualPartVolume:null,confidence:'UNRESOLVED'})
  })
  it('specificity uses additional dimensions when BP provides them',()=>{
    const d=fixture();d.configurations[0].trim='Platinum';d.applications=d.applications.slice(0,1)
    d.businessPlan[1].trim='Platinum';d.businessPlan[1].annualVolume=10;d.businessPlan[1].monthlyVolumes=[10,...Array(11).fill(0)]
    d.businessPlan.push({...d.businessPlan[1],id:'comfort',trim:'Comfort',annualVolume:20,monthlyVolumes:[20,...Array(11).fill(0)]})
    expect(calculate(d,2026)).toMatchObject({annualPartVolume:10,confidence:'EXACT'})
  })
})
