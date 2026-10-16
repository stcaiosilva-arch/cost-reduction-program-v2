import { describe, expect, it } from 'vitest'
import { autoMapColumns, createImportTemplate, normalizeImport, readImportFile } from './workbook'
import type { ImportSheet, ImportSheetMapping } from '../../types/domain'

describe('import workbook', () => {
  it('maps standard idea columns and counts normalized rows', () => {
    const sheet: ImportSheet = { name: 'Ideias', headers: ['mbi_id','title','category','idea_type','squad_code','owner_name'], rows: [{ mbi_id:'MBI-9-2026-0073',title:'Reduzir custo',category:'Processo',idea_type:'Process',squad_code:'S01',owner_name:'Ana' }] }
    const mapping: ImportSheetMapping = { sheetName:'Ideias',domain:'ideas',columns:autoMapColumns(sheet.headers,'ideas') }
    const result=normalizeImport([sheet],[mapping])
    expect(result.issues).toEqual([])
    expect(result.payload.ideas).toHaveLength(1)
    expect(result.payload.ideas[0]).toMatchObject({mbi_id:'MBI-9-2026-0073',idea_type:'Process',squad_code:'S01'})
  })

  it('rejects an MBI outside the canonical format', () => {
    const sheet: ImportSheet = { name: 'Ideias', headers: ['mbi_id','title','category','idea_type','squad_code','owner_name'], rows: [{ mbi_id:'MBI-2026001',title:'Reduzir custo',category:'Processo',idea_type:'Process',squad_code:'S01',owner_name:'Ana' }] }
    const mapping: ImportSheetMapping = { sheetName:'Ideias',domain:'ideas',columns:autoMapColumns(sheet.headers,'ideas') }
    expect(normalizeImport([sheet],[mapping]).issues).toEqual(expect.arrayContaining([expect.objectContaining({ field:'mbi_id', severity:'error' })]))
  })

  it('blocks duplicated keys and missing required values', () => {
    const sheet: ImportSheet = { name:'Departamentos',headers:['code','name'],rows:[{code:'PC',name:'Production Control'},{code:'PC',name:''}] }
    const mapping: ImportSheetMapping = { sheetName:'Departamentos',domain:'departments',columns:autoMapColumns(sheet.headers,'departments') }
    const result=normalizeImport([sheet],[mapping])
    expect(result.issues.filter((issue)=>issue.severity==='error')).toHaveLength(2)
  })

  it('generates the official XLSX template', async () => {
    const template=await createImportTemplate()
    expect(template.type).toContain('spreadsheetml')
    expect(template.size).toBeGreaterThan(1000)
    const sheets=await readImportFile(new File([template],'modelo.xlsx',{type:template.type}))
    expect(sheets.map((sheet)=>sheet.name)).toEqual(expect.arrayContaining(['Ideias','Forecast','Actual']))
  }, 15000)

  it('shows a useful error for a file renamed to XLSX', async () => {
    const file=new File(['isto não é uma planilha'],'dados.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
    await expect(readImportFile(file)).rejects.toThrow('não é um XLSX válido')
  })
})
