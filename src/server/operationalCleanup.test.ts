// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { copyFile, mkdtemp, readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LocalDatabase } from './localDb'
import type { Profile } from '../types/domain'
import { readHistoricalWorkbook } from '../lib/import/historicalWorkbook'
import { reconcileHistoricalSource } from '../lib/import/historical'
const operationalPath=join(process.cwd(),'src/mocks/local-db.json')
const sourcePath=join(process.cwd(),'data/corporate-sources/ideas/PC Dept Cost Saving - Ideas list.xlsx')

describe.skipIf(!existsSync(operationalPath))('limpeza operacional em cópia',()=>{
  let file:string,db:LocalDatabase,admin:Profile,original:string
  beforeEach(async()=>{
    const dir=await mkdtemp(join(tmpdir(),'crp-cleanup-'))
    file=join(dir,'local-db.json')
    await copyFile(operationalPath,file)
    original=await readFile(file,'utf8')
    db=new LocalDatabase(file,join(process.cwd(),'src/mocks/seedData.json'))
    admin=await db.run(false,d=>d.snapshot.profiles.find(p=>p.role==='ADMIN')!)
  })
  it('preserva contas e autenticação, cria backup e não semeia dados fictícios ao reiniciar',async()=>{
    const before=JSON.parse(original)
    const preview=await db.previewOperationalCleanup(admin)
    expect(preview.file).toBe(file)
    expect(JSON.stringify(preview)).not.toContain('credentials')
    const result=await db.cleanOperationalData(admin,{revision:preview.revision,hash:preview.hash})
    expect(await readFile(result.backup,'utf8')).toBe(original)
    const after=JSON.parse(await readFile(file,'utf8'))
    expect(after.snapshot.profiles).toEqual(before.snapshot.profiles)
    expect(after.auth).toEqual(before.auth)
    expect(after.userAudit).toEqual(before.userAudit)
    expect(after.snapshot.ideas).toEqual([])
    expect(after.snapshot.squads.every((s:{members:unknown[]})=>s.members.length===0)).toBe(true)
    expect(after.participants).toEqual([])
    const restarted=new LocalDatabase(file,join(process.cwd(),'src/mocks/seedData.json'))
    expect(await restarted.run(false,d=>d.snapshot.ideas.length)).toBe(0)
    expect((await readdir(join(file,'..'))).length).toBeGreaterThan(0)
  })
  it('exige nova prévia quando o banco muda',async()=>{
    const preview=await db.previewOperationalCleanup(admin)
    await db.run(true,d=>{d.snapshot.notifications.push({id:'changed',title:'Mudança',message:'',type:'info',date:'',read:false})})
    await expect(db.cleanOperationalData(admin,{revision:preview.revision,hash:preview.hash})).rejects.toThrow('nova prévia')
  })
  it.skipIf(!existsSync(sourcePath))('produz fila da planilha real após limpar a cópia, sem carregar ideias',async()=>{
    const preview=await db.previewOperationalCleanup(admin)
    await db.cleanOperationalData(admin,{revision:preview.revision,hash:preview.hash})
    const bytes=await readFile(sourcePath)
    const source=await readHistoricalWorkbook(bytes,'PC Dept Cost Saving - Ideas list.xlsx','test-source')
    const snapshot=await db.run(false,d=>d.snapshot)
    const result=reconcileHistoricalSource(source,snapshot)
    expect(result.rowCount).toBeGreaterThan(1000)
    expect(result.groups.length).toBeGreaterThan(900)
    expect(result.names.some(n=>n.originalName.toLowerCase().includes('joão correia')&&n.squads.some(s=>s.includes('08')))).toBe(true)
    expect(snapshot.ideas).toHaveLength(0)
  },60000)
  it.skipIf(!existsSync(sourcePath))('carrega todos os grupos com pendências e reimporta sem duplicar',async()=>{
    const preview=await db.previewOperationalCleanup(admin)
    await db.cleanOperationalData(admin,{revision:preview.revision,hash:preview.hash})
    const bytes=await readFile(sourcePath)
    await db.rpc(admin,'history.stage',[{fileName:'PC Dept Cost Saving - Ideas list.xlsx',data:bytes.toString('base64'),expectedRevision:0}])
    const first=await db.rpc(admin,'history.importPendingBatch',[{expectedRevision:1}]) as {imported:number;pending:number}
    expect(first.imported).toBe(941)
    expect(first.pending).toBe(941)
    const second=await db.rpc(admin,'history.importPendingBatch',[{expectedRevision:2}]) as {imported:number}
    expect(second.imported).toBe(0)
    const after=JSON.parse(await readFile(file,'utf8'))
    expect(after.snapshot.ideas.flatMap((i:{historical:{rows:number[]}})=>i.historical.rows)).toHaveLength(1042)
    expect(after.snapshot.ideas.filter((i:{annualApproval?:unknown})=>i.annualApproval)).toHaveLength(0)
    expect(after.snapshot.profiles).toEqual(JSON.parse(original).snapshot.profiles)
    expect(after.auth).toEqual(JSON.parse(original).auth)
    await db.run(true,d=>{for(const idea of d.snapshot.ideas)idea.type='Parts'})
    expect(await db.reconcilePendingTypes()).toBeGreaterThan(0)
    expect(await db.reconcilePendingTypes()).toBe(0)
    expect(await db.run(false,d=>d.snapshot.ideas.some(i=>i.type==='Package'))).toBe(true)
  },60000)
})

