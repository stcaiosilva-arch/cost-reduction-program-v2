// @vitest-environment node
import { describe,it,expect } from 'vitest'
import { partVolumeDemo } from '../../mocks/part-volume'
import { defaultImportOptions,parseVolumeNumber,parseVolumeSheet } from './workbook'
import { validateBusinessPlan } from './validation'
import { readImportMatrices } from '../import/workbook'

describe('PPL / BP imports',()=>{
  it('normalizes multi-row PPL headers preserving quantity 2 / 6 and original PN',()=>{
    const options={...defaultImportOptions(),headerRow:6,configurationStartColumn:3}
    const rows=[['Model','','BC4b','BC4b'],['Market','','DOM','EXP'],['Body','','BC4b','BC4b'],['Engine','','1.0 TGDI','1.0 TGDI'],['Transmission','','6AT','6AT'],['P/NO','P/NAME','Comfort','Export'],['ABC 123','Example',2,6],['NOAPP','No application','-',0]]
    const r=parseVolumeSheet({name:'PPL',rows},options,partVolumeDemo()[0].job)
    expect(r.errors).toEqual([]);expect(r.payload.parts[0]).toMatchObject({partNumber:'ABC 123',searchKey:'ABC123'})
    expect(r.payload.applications.map(a=>a.quantityPerVehicle)).toEqual([2,6]);expect(r.payload.configurations[0].transmission).toBe('6AT')
  })
  it('detects duplicates and conflicting quantity instead of quietly overwriting',()=>{
    const r=parseVolumeSheet({name:'PPL',rows:[['P/NO','Name','Config'],['ABC','',1],['ABC','',2]]},defaultImportOptions(),partVolumeDemo()[0].job)
    expect(r.errors.join()).toContain('repetida');expect(r.warnings.join()).toContain('repetido')
  })
  it('friendly headers preserve trim restrictions; metadata mapping never invents code equivalences',()=>{
    const r=parseVolumeSheet({name:'PPL',rows:[['EC','','TGDI'],['P/NO','Name','Platinum'],['A','Part',1]]},{...defaultImportOptions(),headerRow:2,metadataRows:{engine:1}},partVolumeDemo()[0].job)
    expect(r.payload.configurations[0]).toMatchObject({trim:'Platinum',engine:'TGDI',ec:'TGDI'})
  })
  it('does not inherit an engine from a different model in grouped BP',()=>{
    const r=parseVolumeSheet({name:'BP',rows:[['Model','Market','Body','Engine','Transmission','TOTAL'],['BC4b','DOM','BC4b','TGDI','6AT',10],['SU2b','DOM','SU2b','','',20]]},{...defaultImportOptions(),kind:'bp'},partVolumeDemo()[1].job)
    expect(r.payload.businessPlan[1]).toMatchObject({model:'SU2b',engine:'UNKNOWN',transmission:'UNKNOWN'})
  })
  it('does not merge search-key collisions',()=>{
    const r=parseVolumeSheet({name:'PPL',rows:[['P/NO','P/NAME','Config'],['ABC 123','',1],['ABC123','',1]]},defaultImportOptions(),partVolumeDemo()[0].job)
    expect(r.payload.parts).toHaveLength(2);expect(r.warnings.join()).toContain('Colisão')
  })
  it('rejects malformed quantities and missing P/NO',()=>{
    expect(parseVolumeSheet({name:'PPL',rows:[['P/NO','Name','Config'],['A','',-2],['B','','invalid']]},defaultImportOptions(),partVolumeDemo()[0].job).errors).toHaveLength(2)
    expect(parseVolumeSheet({name:'PPL',rows:[['Name','Config'],['A',1]]},defaultImportOptions(),partVolumeDemo()[0].job).errors.join()).toContain('P/NO')
  })
  it('normalizes grouped BP, identifies subtotal / total / grand total, and validates detail sums',()=>{
    const header=['Model','Market','Body','Engine','Transmission','JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ','TOTAL']
    const r=parseVolumeSheet({name:'BP',rows:[header,['BC4b','DOM','BC4b','1.0 TGDI','6AT',10,...Array(11).fill(0),10],['','DOM','','1.0 Kappa','5MT',20,...Array(11).fill(0),20],['BC4b SUBTOTAL','','','','',31,...Array(11).fill(0),31],['BC4b TOTAL','','','','',30,...Array(11).fill(0),30],['GRAND TOTAL','','','','',30,...Array(11).fill(0),30]]},{...defaultImportOptions(),kind:'bp'},partVolumeDemo()[1].job)
    expect(r.errors).toEqual([]);expect(r.payload.businessPlan.map(e=>e.rowKind)).toEqual(['DETAIL','DETAIL','SUBTOTAL','TOTAL','GRAND_TOTAL'])
    expect(r.payload.businessPlan[1].model).toBe('BC4b');expect(r.warnings.join()).toContain('difere')
  })
  it('small monthly-total difference is a warning; missing values are not zero',()=>{
    const bp=partVolumeDemo()[1].businessPlan;bp[0].annualVolume!+=1
    expect(validateBusinessPlan(bp)).toMatchObject({errors:[],warnings:[expect.stringContaining('arredondamento')]})
    bp[0].annualVolume=null;bp[0].monthlyVolumes[0]=null;expect(validateBusinessPlan(bp).errors.join()).toContain('incompletos')
  })
  it('rejects duplicate detail keys and keeps valid zero',()=>{
    const bp=partVolumeDemo()[1].businessPlan;expect(validateBusinessPlan(bp).errors).toEqual([])
    bp.push({...bp[0],id:'duplicate'});expect(validateBusinessPlan(bp).errors.join()).toContain('duplicado')
  })
  it.each([['22,183',22183],['22.183',22183],['1,5',1.5],['0',0],['',null],['-',null]])('numeric format %s',(input,expected)=>{expect(parseVolumeNumber(input)).toBe(expected)})
  it('shared CSV reader preserves physical header rows and quoted fields',async()=>{
    const text='Model;;BC4b\n\nP/NO;P/NAME;Config\nABC;"A; B";2'
    const file={name:'sample.csv',size:text.length,text:async()=>text} as File
    const sheets=await readImportMatrices(file)
    expect(sheets[0].rows[1]).toEqual(['']);expect(sheets[0].rows[2][0]).toBe('P/NO');expect(sheets[0].rows[3][1]).toBe('A; B')
  })
  it('shared XLSX reader handles merged metadata and formula results',async()=>{
    const ExcelJS=await import('exceljs'),w=new ExcelJS.Workbook(),s=w.addWorksheet('PPL')
    s.getCell('A1').value='Model';s.mergeCells('C1:D1');s.getCell('C1').value='BC4b'
    s.addRow(['P/NO','P/NAME','Config 1','Config 2']);s.addRow(['ABC','Part',{formula:'1+1',result:2},6])
    const bytes=await w.xlsx.writeBuffer(), buffer=new Uint8Array(bytes as unknown as ArrayBuffer).buffer
    const sheets=await readImportMatrices({name:'ppl.xlsx',size:bytes.byteLength,arrayBuffer:async()=>buffer} as File)
    expect(sheets[0].rows[0].slice(2)).toEqual(['BC4b','BC4b'])
    const r=parseVolumeSheet(sheets[0],{...defaultImportOptions(),headerRow:2},partVolumeDemo()[0].job)
    expect(r.payload.applications.map(a=>a.quantityPerVehicle)).toEqual([2,6])
  },30000)
})
