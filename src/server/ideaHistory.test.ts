// @vitest-environment node
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ExcelJS from 'exceljs'
import { LocalDatabase } from './localDb'
import { MOCK_USERS } from '../mocks/authMocks'
import { emptyIdeaHistory } from '../lib/import/historical'
import type { AppSnapshot, Idea } from '../types/domain'
import type { HistoricalDecision, HistoricalSource, IdeaHistoryState, YearRoster } from '../types/ideaHistory'

let dir:string,db:LocalDatabase
const admin=MOCK_USERS.ADMIN,member=MOCK_USERS.SQUAD_MEMBER
const seed=join(process.cwd(),'src/mocks/seedData.json')
const cells:(string|number|boolean|null)[]=Array(28).fill(null)
Object.assign(cells,{0:'PC',4:'MBI-1-2026-0001',6:'SQUAD 01',7:'Marcos',8:'Melhoria histórica',10:'12345 67890',12:'PARTS',13:'LI3',16:2026,21:100})
const source:HistoricalSource={hash:'a'.repeat(64),fileName:'fonte.xlsx',sheet:'COST SAVING IDEAS (ALL)',rows:[{row:2,cells}]}
const decision:HistoricalDecision={key:'MBI-1-2026-0001',rows:[2],title:'Melhoria histórica',status:'LI3',type:'Parts',squadId:'squad-1',originYear:2026,originSquadId:'squad-1',annualSaving:100,responsibleName:'Marcos',reason:'Origem e total conferidos'}
async function prepare(){await db.run(true,d=>{d.ideaHistory={...emptyIdeaHistory(),source,resolutions:[{originalName:'Marcos',profileId:member.id,successor:false,reason:'Cadastro conferido'}]}})}
async function load(){return db.rpc(admin,'history.load',[]) as Promise<{state:IdeaHistoryState}>}
beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),'crp-history-'));db=new LocalDatabase(join(dir,'local-db.json'),seed)})
afterEach(async()=>{vi.useRealTimers();await rm(dir,{recursive:true,force:true})})

describe('importação histórica no servidor LAN',()=>{
  it('registra origem de novas ideias no servidor e não permite forjá-la na criação',async()=>{
    const snapshot=await db.rpc(admin,'getSnapshot',[]) as AppSnapshot
    const draft={...snapshot.ideas[0],id:undefined,mbiId:undefined,status:'Brainstorm (LI1)',squadId:'squad-1',approvedSaving:0,actualSaving:0,forecastSaving:0}
    const idea=await db.rpc(member,'createIdea',[draft]) as Idea
    expect(idea.origin?.year).toBe(new Date().getFullYear());expect(idea.origin?.squadId).toBe('squad-1')
    await expect(db.rpc(member,'createIdea',[{...draft,origin:{year:2025,squadId:'squad-8'}}])).rejects.toThrow('Metadados')
  })
  it('prepara apenas a aba solicitada e preserva arquivo original; reenvio não duplica fonte',async()=>{
    const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('COST SAVING IDEAS (ALL)')
    sheet.addRow(['Dept.','Type','TDC Type','No','MBI ID','KD System','Squad','Responsible','Idea Title','Description','Part Number','Model','Category','LI Status','PC Status','Idea EPI Date','Year','Month','EPI Date','EO ID','ECR ID','R$ per Year'])
    sheet.addRow(cells);workbook.addWorksheet('Outra aba').addRow(['Não importar'])
    const data=Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64')
    await db.rpc(admin,'history.stage',[{fileName:'fonte.xlsx',data,expectedRevision:0}])
    const first=await load();expect(first.state.source?.rows).toHaveLength(1)
    expect(first.state.revision).toBe(1)
    const before=(await db.rpc(admin,'getSnapshot',[]) as AppSnapshot).ideas.length
    await db.rpc(admin,'history.stage',[{fileName:'fonte.xlsx',data,expectedRevision:1}])
    expect((await load()).state.revision).toBe(1)
    expect((await db.rpc(admin,'getSnapshot',[]) as AppSnapshot).ideas).toHaveLength(before)
    expect((await readdir(dir)).some(n=>n.endsWith('.xlsx'))).toBe(true)
  })
  it('nega fonte sem layout e mantém o estado anterior',async()=>{
    const workbook=new ExcelJS.Workbook();workbook.addWorksheet('Outra aba').addRow(['A'])
    await expect(db.rpc(admin,'history.stage',[{fileName:'errada.xlsx',data:Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64'),expectedRevision:0}])).rejects.toThrow('Aba')
    expect((await load()).state.source).toBeUndefined()
  })
  it('preserva dados existentes, faz backup e importa grupo uma única vez, inclusive após reiniciar',async()=>{
    await prepare()
    const before=await db.rpc(admin,'getSnapshot',[]) as AppSnapshot
    const idea=await db.rpc(admin,'history.commitGroup',[{expectedRevision:0,decision}]) as Idea
    const restarted=new LocalDatabase(join(dir,'local-db.json'),seed)
    const after=await restarted.rpc(admin,'getSnapshot',[]) as AppSnapshot
    expect(after.profiles).toEqual(before.profiles);expect(after.ideas).toHaveLength(before.ideas.length+1)
    expect(after.ideas.find(i=>i.id===idea.id)?.historical?.rows).toEqual([2])
    const duplicate=await restarted.rpc(admin,'history.commitGroup',[{expectedRevision:1,decision}]) as Idea
    expect(duplicate.id).toBe(idea.id)
    expect((await readdir(dir)).filter(n=>n.includes('before-historical'))).toHaveLength(1)
    const raw=JSON.parse(await readFile(join(dir,'local-db.json'),'utf8'))
    expect(raw.ideaHistory.decisions).toHaveLength(1)
  })
  it('bloqueia revisão concorrente, reset e importação genérica sobre base histórica',async()=>{
    await prepare()
    await expect(db.rpc(admin,'history.commitGroup',[{expectedRevision:99,decision}])).rejects.toThrow('outro usuário')
    await expect(db.reset(admin)).rejects.toThrow('protegida')
    await expect(db.rpc(admin,'commitImport',[{payload:{}}])).rejects.toThrow('conciliação histórica')
  })
  it('não permite forjar origem/rateio, remover ideia histórica ou aprovar pelo caminho genérico',async()=>{
    await prepare();const idea=await db.rpc(admin,'history.commitGroup',[{expectedRevision:0,decision}]) as Idea
    await expect(db.rpc(admin,'updateIdea',[idea.id,{historical:{originYear:2027}}])).rejects.toThrow('servidor')
    await expect(db.rpc(admin,'updateIdea',[idea.id,{status:'Aprovadas (LI4)'}])).rejects.toThrow('aprovação anual')
    await expect(db.mutate(admin,'DELETE',{collection:'ideas',id:idea.id})).rejects.toThrow('rastreabilidade')
    const changed=await db.rpc(admin,'updateIdea',[idea.id,{description:'Descrição revisada'}]) as Idea
    expect(changed.historical).toEqual(idea.historical)
  })
  it('nega preparação e homologação a participantes e gerência',async()=>{
    for(const actor of [member,MOCK_USERS.MANAGER])for(const method of ['history.load','history.stage','history.resolvePerson','history.saveRoster','history.commitGroup','history.approve']){
      await expect(db.rpc(actor,method,[{}])).rejects.toThrow('permissao')
    }
  })
  it('simula sem escrever e aprova com evento e parcelas em uma única transação',async()=>{
    vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2027-02-02T12:00:00Z'))
    await prepare();const idea=await db.rpc(admin,'history.commitGroup',[{expectedRevision:0,decision}]) as Idea
    for(const year of [2026,2027]){
      const revision=(await load()).state.revision
      await db.rpc(admin,'history.saveRoster',[{expectedRevision:revision,year,referenceDate:`${year}-01-01`,reason:'Composição integral confirmada',memberships:[{personId:member.id,squadId:year===2026?'squad-1':'squad-2'}],targets:[{squadId:'squad-2',value:1000}]}])
    }
    const request={expectedRevision:(await load()).state.revision,ideaId:idea.id,approvedAt:'2027-02-01',amount:100,originSquadId:'squad-1'}
    const before=await readFile(join(dir,'local-db.json'),'utf8')
    await db.rpc(admin,'history.previewApproval',[request])
    expect(await readFile(join(dir,'local-db.json'),'utf8')).toBe(before)
    await db.rpc(admin,'history.approve',[request])
    const stored=await db.rpc(admin,'getSnapshot',[]) as AppSnapshot
    const approved=stored.ideas.find(i=>i.id===idea.id)!
    expect(approved.status).toBe('Aprovadas (LI4)');expect(approved.annualApproval?.shares).toEqual([{squadId:'squad-2',numerator:1,denominator:1,amount:100}])
    expect(approved.history.at(-1)?.date).toBe('2027-02-01')
    expect(stored.annualCredits?.total).toBe(100)
    const beneficiary={...member,squadId:'squad-2'}
    expect((await db.rpc(beneficiary,'getSnapshot',[]) as AppSnapshot).ideas.some(i=>i.id===idea.id)).toBe(true)
    expect((await db.rpc(beneficiary,'getSnapshot',[]) as AppSnapshot).annualCredits?.squads.map(s=>s.squadId)).toEqual(['squad-2'])
    expect((await db.rpc(member,'getSnapshot',[]) as AppSnapshot).annualCredits?.total).toBe(0)
    await expect(db.rpc(beneficiary,'updateIdea',[idea.id,{title:'Edição indevida'}])).rejects.toThrow('Squad')
    await expect(db.rpc(admin,'history.approve',[request])).rejects.toThrow('outro usuário')
    await expect(db.rpc(admin,'updateIdea',[idea.id,{approvedSaving:101}])).rejects.toThrow('congelada')
    await db.rpc(admin,'updateIdea',[idea.id,{status:'Implementadas (LI5)'}])
    expect((await load()).state.approvals).toHaveLength(1)
  })
  it('conserva composições já homologadas',async()=>{
    const input={expectedRevision:0,year:2026,referenceDate:'2026-12-31',reason:'Equipe completa conferida',memberships:[{personId:'historical:joao',name:'João Correia',squadId:'squad-8'}],targets:[]}
    await db.rpc(admin,'history.saveRoster',[input])
    await expect(db.rpc(admin,'history.saveRoster',[{...input,expectedRevision:1}])).rejects.toThrow('já homologada')
    const roster=(await load()).state.rosters[0] as YearRoster
    expect(roster.memberships[0].name).toBe('João Correia')
  })
})
