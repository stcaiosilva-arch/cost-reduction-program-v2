import { readFile, unlink, writeFile } from 'node:fs/promises'
import { join, resolve, basename } from 'node:path'
import { createHash } from 'node:crypto'
import { LocalDatabase } from '../src/server/localDb'
import { readHistoricalWorkbook } from '../src/lib/import/historicalWorkbook'
import { historicalTypeFromRows, reconcileHistoricalSource } from '../src/lib/import/historical'

const root=resolve(import.meta.dirname,'..')
const dbFile=join(root,'src/mocks/local-db.json')
const sourceFile=resolve(process.argv[2]??'')
const expectedSourceHash=process.argv[3]
if(!process.argv[2]||!/^[a-f0-9]{64}$/.test(expectedSourceHash??''))throw new Error('Uso: replace-historical-ideas <fonte.xlsx> <sha256-da-fonte>')
const lock=dbFile+'.server.lock'
try{
  const pid=Number(await readFile(lock,'utf8'))
  if(pid){try{process.kill(pid,0);throw new Error('Servidor LAN ativo; pare-o antes de executar a substituição.')}catch(error){if((error as NodeJS.ErrnoException).code!=='ESRCH')throw error}}
  await unlink(lock)
}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error}
const bytes=await readFile(sourceFile)
const hash=createHash('sha256').update(bytes).digest('hex')
if(hash!==expectedSourceHash)throw new Error('Hash da planilha mudou. Revise a fonte antes de executar.')
const db=new LocalDatabase(dbFile,join(root,'src/mocks/seedData.json'))
const before=await db.run(false,d=>({profiles:d.snapshot.profiles,auth:d.auth,ideas:d.snapshot.ideas,history:d.ideaHistory}))
const actor=before.profiles.find(p=>p.role==='ADMIN'&&p.active)
if(!actor||!before.auth)throw new Error('Administrador ativo ou autenticação ausente.')
const source=await readHistoricalWorkbook(bytes,basename(sourceFile),hash)
const prepared=reconcileHistoricalSource(source,{profiles:before.profiles,ideas:[]})
if(source.rows.length!==1042||prepared.groups.length!==941)throw new Error('As contagens da planilha mudaram. Revise antes de limpar.')
if(before.ideas.length===prepared.groups.length&&before.history?.source?.hash===hash&&before.ideas.every(i=>i.historical?.sourceHash===hash&&i.historical.pendingFields?.length)){
  const preview=await db.previewOperationalCleanup(actor)
  const backup=dbFile+'.before-pending-type-correction-'+new Date().toISOString().replace(/[:.]/g,'-')+'.bak'
  await writeFile(backup,await readFile(dbFile),{flag:'wx'})
  const byRow=new Map(source.rows.map(r=>[r.row,r]))
  const changed=await db.run(true,d=>{
    if(d.revision!==preview.revision)throw new Error('Banco alterado após prévia; correção cancelada.')
    let count=0
    for(const idea of d.snapshot.ideas){
      const classification=historicalTypeFromRows(idea.historical!.rows.map(n=>byRow.get(n)!))
      if(idea.type!==classification.type){idea.type=classification.type;count++}
      const pending=new Set(idea.historical!.pendingFields??[])
      if(classification.pending)pending.add('type');else pending.delete('type')
      idea.historical!.pendingFields=[...pending]
    }
    d.ideaHistory!.revision++
    d.ideaHistory!.audit.push({at:new Date().toISOString(),actor:actor.name,action:'pending_type_corrected',detail:JSON.stringify({count,sourceHash:hash})})
    return count
  })
  console.log(JSON.stringify({step:'type-correction',changed,backup,revision:(await db.previewOperationalCleanup(actor)).revision}))
  process.exit(0)
}
if(before.ideas.length!==36||before.ideas.some(i=>i.historical)||before.history?.source)throw new Error('A base não contém apenas as 36 ideias fictícias esperadas. Revise antes de limpar.')
const preview=await db.previewOperationalCleanup(actor)
console.log(JSON.stringify({step:'preview',file:preview.file,revision:preview.revision,counts:preview.counts,preservedAccounts:preview.preservedAccounts.length,sourceHash:hash,sourceRows:source.rows.length,sourceGroups:prepared.groups.length}))
const cleanup=await db.cleanOperationalData(actor,{revision:preview.revision,hash:preview.hash})
console.log(JSON.stringify({step:'cleanup',backup:cleanup.backup}))
await db.rpc(actor,'history.stage',[{fileName:basename(sourceFile),data:bytes.toString('base64'),expectedRevision:0}])
const imported=await db.rpc(actor,'history.importPendingBatch',[{expectedRevision:1}]) as {imported:number;pending:number;total:number}
const after=await db.run(false,d=>({profiles:d.snapshot.profiles,auth:d.auth,ideas:d.snapshot.ideas,credits:d.ideaHistory?.approvals.length??0}))
const covered=after.ideas.flatMap(i=>i.historical?.rows??[]).sort((a,b)=>a-b)
const expected=source.rows.map(r=>r.row).sort((a,b)=>a-b)
if(JSON.stringify(before.profiles)!==JSON.stringify(after.profiles)||JSON.stringify(before.auth)!==JSON.stringify(after.auth)||JSON.stringify(covered)!==JSON.stringify(expected)||after.credits!==0||imported.imported!==prepared.groups.length)throw new Error('Validação após carga falhou; restaure o backup informado antes de reiniciar o servidor.')
console.log(JSON.stringify({step:'complete',...imported,rows:covered.length,preservedAccounts:after.profiles.length,credits:after.credits,revision:(await db.previewOperationalCleanup(actor)).revision}))
