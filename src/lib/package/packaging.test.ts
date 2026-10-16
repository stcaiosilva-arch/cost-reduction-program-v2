import { describe, expect, it } from 'vitest'
import { hasValidMiddleBox, packagingRecords, packagingScenario, packagingVariants, packagingVersion, searchPackaging, synchronizeProposal } from './packaging'
import { demoDraft, draftToData, restoreDraft } from './draft'
import { calculate } from './calculate'
import { packagePremises } from './premises'

describe('packaging directory and fixed logistics',()=>{
  it('retains the authorized source rows, quoted names and English formatted quantities',()=>{
    expect(packagingRecords).toHaveLength(1737)
    expect(new Set(packagingRecords.map(r=>r.partNumber)).size).toBe(1721)
    expect(packagingRecords[0]).toMatchObject({partNumber:'11281-06161',partName:'BOLT-WASHER ASSY, TAPER',partsPerBox:1600,box:{length:280,width:210,height:120}})
    expect(packagingVersion).toMatch(/^packaging-/)
  })
  it('finds exact/partial PN, names and approximate input without selecting a result',()=>{
    expect(searchPackaging('1128106161')[0].partNumber).toBe('11281-06161')
    expect(searchPackaging('11281')[0].partNumber).toContain('11281')
    expect(searchPackaging('washer')[0].partName).toContain('WASHER')
    expect(searchPackaging('11281-06162')[0].partNumber).toBe('11281-06161')
    expect(searchPackaging('')).toEqual([])
    expect(searchPackaging('zzzzmissing')).toEqual([])
  })
  it('prefers APPLY DATA over LAST RECEIVED and retains alternative variants',()=>{
    const variants=packagingVariants('21830-BP100')
    expect(variants).toHaveLength(2)
    expect(variants[0]).toMatchObject({center:'U1',applyDate:'20260713',lastReceived:'20260107'})
    expect(searchPackaging('21830-BP100')[0].id).toBe(variants[0].id)
  })
  it('never fills zero middle dimensions as valid and preserves direct-case quantities',()=>{
    const record=packagingRecords.find(r=>r.box.height===0&&r.boxesPerCase>1)!
    expect(record).toBeDefined()
    expect(hasValidMiddleBox(record)).toBe(false)
    const scenario=packagingScenario(record,demoDraft().actual)
    expect(scenario.hasBox).toBe(false)
    expect(scenario.boxHeight).toBe('')
    expect(Number(scenario.partsPerBox)).toBe(record.partsPerBox*record.boxesPerCase)
    expect(scenario.boxesPerCase).toBe('1')
  })
  it.each([['yes','yes'],['yes','no'],['no','yes'],['no','no']] as const)('synchronizes only unchanged dimensions: case %s, middle %s',(caseChange,middleChange)=>{
    const draft=demoDraft();draft.caseChange=caseChange;draft.middleChange=middleChange
    draft.actual.hasBox=true;draft.actual.boxLength='280';draft.actual.boxWidth='210';draft.actual.boxHeight='120'
    draft.actual.length='1000';draft.proposal.length='900';draft.proposal.partsPerBox='99'
    const next=synchronizeProposal(draft)
    expect(next.proposal.length).toBe(caseChange==='no'?'1000':'900')
    expect(next.proposal.hasBox).toBe(middleChange==='no')
    expect(next.proposal.partsPerBox).toBe('99')
    draft.actual.length='1100'
    if(caseChange==='no')expect(draftToData(draft).proposal.case.length).toBe(1100)
  })
  it('upgrades old draft costs while requiring review and retaining manual values',()=>{
    const draft=demoDraft();draft.exchangeRate='4';draft.inlandBRL='10';draft.reviewConfirmed=true
    const restored=restoreDraft(draft)
    expect(restored.exchangeRate).toBe('5.81');expect(Number(restored.inlandBRL)).toBeCloseTo(4661.5373,8)
    expect(restored.reviewConfirmed).toBe(false);expect(restored.actual).toEqual(draft.actual)
  })
  it.each(['KR','MX','CH','IN'] as const)('applies USD inland once for %s',(origin)=>{
    const draft=demoDraft();draft.origin=origin
    const result=calculate(draftToData(draft))
    expect(result.shippingCostBRL).toBeCloseTo((packagePremises.oceanUSD[origin]+802.33)*5.81,8)
    expect(result.annualSaving).toBeCloseTo(result.shippingCostBRL/9,8)
  })
})
