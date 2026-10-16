import { describe, expect, it } from 'vitest'
import type { AppSnapshot, ProgramImportPayload } from '../../types/domain'
import { buildSnapshotFromImport, emptyImportPayload, mergeImportPayload, previewLocalImport } from './localImport'

const blank: AppSnapshot = { profiles:[], squads:[], ideas:[], monthlySavings:[], meetings:[], actions:[], mbi:[], notifications:[], generatedReports:[] }

function payload(): ProgramImportPayload {
  const value=emptyImportPayload()
  value.departments=[{code:'PC',name:'Production Control'}]
  value.squads=[{code:'S01',name:'Squad 01',annual_target:1200}]
  value.members=[{external_key:'M1',squad_code:'S01',member_name:'Ana',department_code:'PC'}]
  value.ideas=[{mbi_id:'MBI-1-2026-0001',title:'Ideia',category:'Processo',idea_type:'Process',squad_code:'S01',owner_name:'Ana',approved_saving:300}]
  value.forecasts=[{idea_mbi_id:'MBI-1-2026-0001',reference_month:'2026-01-01',forecast_value:100}]
  value.actuals=[{idea_mbi_id:'MBI-1-2026-0001',reference_month:'2026-01-01',actual_value:80}]
  return value
}

describe('local import',()=>{
  it('previews inserts and rejects broken references',()=>{
    const valid=payload(), preview=previewLocalImport(blank,undefined,valid)
    expect(preview.inserts.ideas).toBe(1)
    expect(preview.issues).toEqual([])
    valid.actions=[{external_key:'A1',description:'Ação',squad_code:'INVALID',owner_name:'Ana',due_date:'2026-01-01'}]
    expect(previewLocalImport(blank,undefined,valid).issues).toEqual(expect.arrayContaining([expect.objectContaining({domain:'actions',field:'squad_code'})]))
  })

  it('upserts repeated keys instead of duplicating them',()=>{
    const first=payload(), second=emptyImportPayload()
    second.ideas=[{...first.ideas[0],title:'Ideia atualizada'}]
    const merged=mergeImportPayload(first,second)
    expect(merged.ideas).toHaveLength(1)
    expect(merged.ideas[0].title).toBe('Ideia atualizada')
    expect(previewLocalImport(buildSnapshotFromImport(blank,first),first,second).updates.ideas).toBe(1)
  })

  it('builds linked app data and dashboard aggregates',()=>{
    const snapshot=buildSnapshotFromImport(blank,payload())
    expect(snapshot.squads[0]).toMatchObject({ideasCount:1,saving:300,target:1200})
    expect(snapshot.ideas[0]).toMatchObject({forecastSaving:100,actualSaving:80})
    expect(snapshot.monthlySavings[0]).toMatchObject({target:100,forecast:100,actual:80})
    expect(snapshot.squads[0].members[0].department).toBe('Production Control')
  })
})
