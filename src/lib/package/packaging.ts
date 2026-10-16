import directory from './packaging-directory.json'
import type { Draft, ScenarioDraft } from './draft'

export type PackagingRecord = typeof directory.records[number]
export interface PackagingReference { version: string; record: PackagingRecord }
export const packagingVersion = directory.version
export const packagingRecords: PackagingRecord[] = directory.records
export function readPackagingReference(value: unknown): PackagingReference | undefined {
  // Older drafts stored an unrelated PPL/BP object in pnReference.
  if(!value||typeof value!=='object'||!('record' in value)||!('version' in value)||typeof value.version!=='string')return undefined
  const r=value.record
  if(!r||typeof r!=='object'||!('id' in r)||!('partNumber' in r)||!('box' in r)||!('case' in r)||typeof r.id!=='string'||typeof r.partNumber!=='string')return undefined
  return structuredClone(value) as PackagingReference
}
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')
export function packagingVariants(pn: string) {
  return packagingRecords.filter(r => normalize(r.partNumber) === normalize(pn)).sort((a,b) => b.applyDate.localeCompare(a.applyDate) || b.lastReceived.localeCompare(a.lastReceived) || a.sourceRow-b.sourceRow)
}
function near(a: string,b: string) {
  if (Math.abs(a.length-b.length)>1) return false
  let i=0,j=0,edits=0
  while(i<a.length&&j<b.length) {
    if(a[i]===b[j]) {i++;j++;continue}
    if(++edits>1)return false
    if(a.length>=b.length)i++
    if(b.length>=a.length)j++
  }
  return edits+(a.length-i)+(b.length-j)<=1
}
export function searchPackaging(query: string) {
  const q=normalize(query)
  if(!q)return []
  const grouped=new Map<string,{record:PackagingRecord;score:number}>()
  for(const r of packagingRecords) {
    const pn=normalize(r.partNumber),name=normalize(r.partName)
    const score=pn===q?100:pn.startsWith(q)?90:pn.includes(q)?80:name.includes(q)?70:q.length>=4&&(near(pn,q)||r.partName.split(/\W+/).some(w=>near(normalize(w),q)))?40:0
    if(score&&!grouped.has(pn))grouped.set(pn,{record:packagingVariants(r.partNumber)[0],score})
  }
  return [...grouped.values()].sort((a,b)=>b.score-a.score||a.record.partNumber.localeCompare(b.record.partNumber)).slice(0,12).map(r=>r.record)
}
export function hasValidMiddleBox(r: PackagingRecord) { return Object.values(r.box).every(v=>v>0) }
export function packagingScenario(r: PackagingRecord, current: ScenarioDraft): ScenarioDraft {
  return {...current, hasBox: hasValidMiddleBox(r), boxLength:r.box.length>0?String(r.box.length):'', boxWidth:r.box.width>0?String(r.box.width):'', boxHeight:r.box.height>0?String(r.box.height):'', length:String(r.case.length), width:String(r.case.width), height:String(r.case.height), partsPerBox:String(hasValidMiddleBox(r)?r.partsPerBox:r.partsPerBox*r.boxesPerCase), boxesPerCase:hasValidMiddleBox(r)?String(r.boxesPerCase):'1'}
}
// The calculation and displayed form share this normalization, including draft recovery.
export function synchronizeProposal(d: Draft): Draft {
  const p={...d.proposal},a=d.actual
  if(d.caseChange==='no') {p.length=a.length;p.width=a.width;p.height=a.height}
  if(d.middleChange==='no') {p.hasBox=a.hasBox;p.boxLength=a.boxLength;p.boxWidth=a.boxWidth;p.boxHeight=a.boxHeight}
  if(!p.hasBox)p.boxesPerCase='1'
  return {...d,proposal:p}
}
