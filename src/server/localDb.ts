import { readFile, writeFile, rename, mkdir, open, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { z } from 'zod'
import { MOCK_USERS } from '../mocks/authMocks'
import { scopeSnapshot, scopeMce, canReadIdea, canReadNotification } from '../lib/permissions/scope'
import { validateUser, type UserAudit } from '../lib/permissions/userManagement'
import { hasPermission, type Permission } from '../lib/permissions'
import { IDEA_STATUSES } from '../lib/ideaStatus'
import { resolveOwnerProfileId } from '../lib/memberIdeas'
import { buildSnapshotFromImport, mergeImportPayload, previewLocalImport } from '../lib/import/localImport'
import { calculateActual, generateForecasts, validateConfiguration } from '../lib/mce/calculations'
import { emptyMceState, type MceConfiguration, type MceSaveMonthRequest } from '../types/mce'
import type { AppSnapshot, Profile, Idea, IdeaAttachment, ImportCommitRequest, ImportJob, ProgramImportPayload, GeneratedReport, ReportFilterRequest, NotificationItem, ProgramAction } from '../types/domain'
import type { UserRole } from '../types/auth'
import { LocalAuth, type AuthState } from './localAuth'
import { managerRoster, managerRosterVersion } from './managerRoster'
import { partVolumeDemo } from '../mocks/part-volume'
import { validateMapping, validatePayload } from '../lib/part-volume/validation'
import { normalizePartNumber, normalizeValue } from '../lib/part-volume/normalizer'
import type { PartVolumeImportPayload, PartVolumeMappingRule } from '../types/part-volume'
import { packageParticipants, searchPackageParticipants, type PackageParticipant } from '../lib/package/participants'
import { applyParticipantSquads } from '../lib/package/participantSquads'
import { packageSchema } from '../lib/package/schema'
import { calculate } from '../lib/package/calculate'
import { packageManifest } from '../lib/package/manifest'
import { validatePackageContext } from '../lib/package/authorization'
import type { EmployeeLink, IdeaSubmission, PackageContext, PackageRevision } from '../types/studio'
import type { IdeaHistoryState, YearRoster } from '../types/ideaHistory'
import { annualCreditSummary, buildHistoricalIdea, buildPendingHistoricalIdeas, calculateAnnualApproval, emptyIdeaHistory, historicalTypeFromRows, normalizeHistoricalName, projectHistoricalSquads, reconcileHistoricalSource, validateRoster, validDate } from '../lib/import/historical'
import { readHistoricalWorkbook } from '../lib/import/historicalWorkbook'

interface StoredFile { data:string; mimeType:string }
interface Database {
  managerRosterVersion?:string
  version:1
  revision:number
  snapshot:AppSnapshot
  evidence:IdeaAttachment[]
  files:Record<string,StoredFile>
  imports:ImportJob[]
  importPayload?:ProgramImportPayload
  volume:PartVolumeImportPayload[]
  volumeRules:PartVolumeMappingRule[]
  participants:PackageParticipant[]
  employees:EmployeeLink[]
  packageRevisions:PackageRevision[]
  submissions:Record<string,string>
  auth?:AuthState
  userAudit?:UserAudit[]
  ideaHistory?:IdeaHistoryState
}
class HttpError extends Error { constructor(public status:number,message:string){super(message)} }
function check(ok:unknown,message:string,status=400): asserts ok { if(!ok)throw new HttpError(status,message) }
const text = z.string().min(1).max(2000)
const draftSchema = z.object({title:text,description:z.string(),category:text,type:z.enum(['Package','Parts','Process']),status:z.enum(IDEA_STATUSES),squadId:text,department:z.string(),owner:text,creator:z.string(),expectedSaving:z.number().nonnegative().finite(),approvedSaving:z.number().nonnegative().finite(),forecastSaving:z.number().nonnegative().finite(),actualSaving:z.number().nonnegative().finite(),createdAt:z.string().max(100),plannedImplementation:z.string(),validation:z.string(),priority:z.enum(['Baixa','Média','Alta','Crítica']),risk:z.enum(['Baixo','Médio','Alto']),tags:z.array(z.string())}).passthrough()
const mutableCollections = ['ideas','squads','meetings','actions','notifications','mbi','monthlySavings'] as const
function permission(role:UserRole,p:Permission){check(hasPermission(role,p),'Seu perfil nao possui permissao para esta operacao.',403)}
function scope(actor:Profile,squadId:string){check(actor.role!=='SQUAD_MEMBER'||Boolean(actor.squadId)&&actor.squadId===squadId,'Voce pode acessar somente seu Squad.',403)}
function ideaAccess(actor:Profile,idea:Idea){permission(actor.role,'canEditIdea');scope(actor,idea.squadId)}
function counts(db:Database){return Object.fromEntries(Object.entries(db.snapshot).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,(v as unknown[]).length]))}
function cleanupPreview(db:Database,file:string,hash:string){
  return {file,revision:db.revision,hash,counts:{...counts(db),evidence:db.evidence.length,files:Object.keys(db.files).length,imports:db.imports.length,volume:db.volume.length,volumeRules:db.volumeRules.length,participants:db.participants.length,employees:db.employees.length,packageRevisions:db.packageRevisions.length,submissions:Object.keys(db.submissions).length,historySources:db.ideaHistory?.source?1:0,historyApprovals:db.ideaHistory?.approvals.length??0},preservedAccounts:db.snapshot.profiles.map(p=>({id:p.id,name:p.name,role:p.role,active:p.active,username:p.username})),provisionalSquadLinks:db.snapshot.profiles.filter(p=>p.squadId).length}
}
function snapshotSquadExists(db:Database,id:string){return db.snapshot.squads.some(squad=>squad.id===id)}
const demoNotificationIds=new Set(['n1','n2','n3','n4'])
function notify(snapshot:AppSnapshot,item:Omit<NotificationItem,'id'|'date'|'read'>){
  snapshot.notifications.unshift({id:randomUUID(),date:new Date().toISOString(),read:false,...item})
}
function dueAlert(action:ProgramAction):NotificationItem|null {
  if(['Completed','Cancelled'].includes(action.status)||!/^\d{4}-\d{2}-\d{2}$/.test(action.dueDate))return null
  const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()),delta=(Date.parse(action.dueDate)-today)/86400000
  if(!Number.isFinite(delta)||delta<0||delta>2)return null
  return {id:`action-due:${action.id}:${action.dueDate}`,title:'Ação próxima do prazo',message:`${action.description} vence em ${action.dueDate}.`,type:'critical',date:new Date().toISOString(),read:false,squadId:action.squadId,href:'/actions'}
}

/** One queue per server serializes read-modify-write transactions. Commit by atomic rename. */
export class LocalDatabase {
  private queue:Promise<unknown> = Promise.resolve()
  private state?:Database
  private listeners = new Set<(revision:number)=>void>()
  constructor(private file:string,private seedFile:string){}
  subscribe(listener:(revision:number)=>void){this.listeners.add(listener);return ()=>{this.listeners.delete(listener)}}
  async registerManagerRoster(){
    if(await this.run(false,db=>db.managerRosterVersion===managerRosterVersion))return
    return this.run(true,async db=>{
      if(db.managerRosterVersion===managerRosterVersion)return
      for(const entry of managerRoster){
        const matches=db.snapshot.profiles.filter(p=>p.username===entry.username)
        check(matches.length<=1,'HMC duplicado no cadastro gerencial.')
        check(!matches[0]||normalizeHistoricalName(matches[0].name)===normalizeHistoricalName(entry.name),'Nome diferente no HMC gerencial; concilie o cadastro antes de prosseguir.')
        check(!matches[0]||matches[0].role!=='ADMIN','Cadastro gerencial em conflito com ADMIN.')
      }
      await writeFile(this.file+'.before-manager-registration-'+randomUUID()+'.bak',JSON.stringify(db,null,2),'utf8')
      for(const entry of managerRoster){
        const previous=db.snapshot.profiles.find(p=>p.username===entry.username)
        const profile:Profile={...previous,id:previous?.id??randomUUID(),username:entry.username,name:entry.name,email:previous?.email??'',department:entry.managementArea||previous?.department||'',managementArea:entry.managementArea||previous?.managementArea||undefined,role:'MANAGER',programFunction:'Gerência',squadId:undefined,active:previous?.active??true}
        db.snapshot.profiles=[...db.snapshot.profiles.filter(p=>p.id!==profile.id),profile]
        for(const participant of db.participants)if(participant.profileId===profile.id||participant.hmc===entry.username){participant.profileId=profile.id;participant.active=false;participant.isScrumMaster=false}
        for(const squad of db.snapshot.squads)for(const member of squad.members)if(member.profileId===profile.id)member.active=false
        ;(db.userAudit??=[]).unshift({id:randomUUID(),actorId:'system:'+managerRosterVersion,userId:profile.id,at:new Date().toISOString(),action:previous?'updated':'created',before:previous??null,after:profile})
      }
      db.managerRosterVersion=managerRosterVersion
    })
  }
  async refreshActionReminders(){
    const needed=await this.run(false,db=>db.snapshot.actions.some(action=>{const alert=dueAlert(action);return alert&&!db.snapshot.notifications.some(item=>item.id===alert.id)}))
    if(needed)await this.run(true,db=>{for(const action of db.snapshot.actions){const alert=dueAlert(action);if(alert&&!db.snapshot.notifications.some(item=>item.id===alert.id))db.snapshot.notifications.unshift(alert)}})
  }
  private async seed():Promise<Database>{
    const snapshot=JSON.parse(await readFile(this.seedFile,'utf8')) as AppSnapshot
    snapshot.profiles=Object.values(MOCK_USERS)
    snapshot.mce=emptyMceState()
    return {version:1,revision:0,snapshot,evidence:[],files:{},imports:[],volume:partVolumeDemo(),volumeRules:[],participants:structuredClone([...packageParticipants]),employees:[],packageRevisions:[],submissions:{}}
  }
  private async read(){
    if(!this.state){
      try{this.state=JSON.parse(await readFile(this.file,'utf8')) as Database;check(this.state.version===1&&this.state.snapshot,'Formato de banco invalido.')}catch(error){
        if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error
        this.state=await this.seed();await this.persist(this.state)
      }
    }
    this.state.participants??=structuredClone([...packageParticipants]);this.state.employees??=[];this.state.packageRevisions??=[];this.state.submissions??={}
    this.state.snapshot.profiles=this.state.snapshot.profiles.map(p=>({...p,role:(p.role as string)==='SQUAD_LEADER'?'SQUAD_MEMBER':p.role}))
    return this.state
  }
  private async persist(db:Database){
    await mkdir(dirname(this.file),{recursive:true})
    const temp=this.file+'.'+randomUUID()+'.tmp'
    await writeFile(temp,JSON.stringify(db,null,2),'utf8')
    for(let attempt=0;;attempt++){
      try{await rename(temp,this.file);break}
      catch(error){
        const code=(error as NodeJS.ErrnoException).code
        if(process.platform!=='win32'||!['EPERM','EACCES','EBUSY'].includes(code??'')||attempt>=5)throw error
        // Antivirus/indexing can briefly lock the destination on Windows.
        // Retry the atomic replace; never delete the existing database.
        await delay(25*(attempt+1))
      }
    }
  }
  run<T>(write:boolean,operation:(db:Database)=>T|Promise<T>):Promise<T>{
    const task=this.queue.then(async()=>{
      const current=await this.read(),next=write?structuredClone(current):current
      const result=await operation(next)
      if(write){next.revision=current.revision+1;await this.persist(next);this.state=next;for(const listener of this.listeners)listener(next.revision)}
      return structuredClone(result)
    })
    this.queue=task.catch(()=>undefined)
    return task
  }
  reset(actor:Profile){const role=actor.role;permission(role,'canResetTestData');return this.run(true,async db=>{check(!db.ideaHistory?.source&&!db.ideaHistory?.approvals.length&&!db.ideaHistory?.rosters.length&&!db.ideaHistory?.resolutions.length,'Base histórica protegida: não utilize reset de dados de teste.');const deleted=counts(db),seed=await this.seed();const profiles=db.snapshot.profiles;Object.assign(db,seed);db.snapshot.profiles=profiles;return {deleted,removedFiles:0,storageWarnings:[]}})}
  async previewOperationalCleanup(actor:Profile){
    permission(actor.role,'canImportData')
    return this.run(false,async db=>cleanupPreview(db,this.file,createHash('sha256').update(await readFile(this.file)).digest('hex')))
  }
  async cleanOperationalData(actor:Profile,expected:{revision:number;hash:string}){
    permission(actor.role,'canImportData')
    return this.run(true,async db=>{
      check(db.revision===expected.revision,'Banco alterado. Gere nova prévia.',409)
      const hash=createHash('sha256').update(await readFile(this.file)).digest('hex')
      check(hash===expected.hash,'Banco alterado. Gere nova prévia.',409)
      const preview=cleanupPreview(db,this.file,hash)
      const backup=this.file+'.before-operational-cleanup-'+new Date().toISOString().replace(/[:.]/g,'-')+'.bak'
      await writeFile(backup,await readFile(this.file),{flag:'wx'})
      const profiles=db.snapshot.profiles
      db.snapshot={...(await this.seed()).snapshot,profiles,squads:db.snapshot.squads.map(s=>({...s,leader:'',members:[],departments:[],target:0,saving:0,ideasCount:0,approvedCount:0,implementedCount:0,meetingsCount:0,openActions:0,performance:0})),ideas:[],monthlySavings:[],meetings:[],actions:[],mbi:[],notifications:[],generatedReports:[],mce:emptyMceState()}
      db.evidence=[];db.files={};db.imports=[];delete db.importPayload;db.volume=[];db.volumeRules=[];db.participants=[];db.employees=[];db.packageRevisions=[];db.submissions={};db.ideaHistory=emptyIdeaHistory()
      // Keep profile squad IDs as provisional access bindings until the real roster is homologated.
      return {...preview,backup}
    })
  }
  async reconcilePendingTypes(){
    const needed=await this.run(false,db=>{
      const source=db.ideaHistory?.source;if(!source)return false
      const byRow=new Map(source.rows.map(r=>[r.row,r]))
      return db.snapshot.ideas.some(idea=>idea.historical?.sourceHash===source.hash&&idea.historical.pendingFields?.length&&idea.historical.rows.some(n=>byRow.has(n))&&idea.type!==historicalTypeFromRows(idea.historical.rows.map(n=>byRow.get(n)!).filter(Boolean)).type)
    })
    if(!needed)return 0
    return this.run(true,async db=>{
      const source=db.ideaHistory?.source;check(source,'Fonte histórica ausente.')
      const byRow=new Map(source.rows.map(r=>[r.row,r]))
      await writeFile(this.file+'.before-pending-type-correction-'+randomUUID()+'.bak',JSON.stringify(db,null,2),'utf8')
      let changed=0
      for(const idea of db.snapshot.ideas.filter(i=>i.historical?.sourceHash===source.hash&&i.historical.pendingFields?.length)){
        const rows=idea.historical!.rows.map(n=>byRow.get(n)!).filter(Boolean)
        if(!rows.length)continue
        const classification=historicalTypeFromRows(rows)
        if(idea.type!==classification.type){idea.type=classification.type;changed++}
        const pending=new Set(idea.historical!.pendingFields)
        if(classification.pending)pending.add('type');else pending.delete('type')
        idea.historical!.pendingFields=[...pending]
      }
      db.ideaHistory!.revision++
      db.ideaHistory!.audit.push({at:new Date().toISOString(),actor:'system',action:'pending_type_corrected',detail:JSON.stringify({sourceHash:source.hash,changed})})
      return changed
    })
  }
  mutate(actor:Profile,method:string,input:unknown){
    const role=actor.role
    const body=z.object({collection:z.enum(mutableCollections),id:z.string().optional(),record:z.record(z.unknown()).optional(),changes:z.record(z.unknown()).optional()}).parse(input)
    if(body.collection==='ideas'&&method==='POST')return this.rpc(actor,'createIdea',[body.record])
    if(body.collection==='ideas'&&method==='PUT')return this.rpc(actor,'updateIdea',[body.id,body.changes])
    return this.run(true,db=>{
      const collection=body.collection,rows=db.snapshot[collection] as unknown as Record<string,unknown>[]
      const current=rows.find(row=>String(row.id??row.monthNumber)===body.id)
      const value=method==='POST'?body.record:body.changes
      if(collection==='ideas'){
        check(method==='DELETE','Use createIdea/updateIdea para validar o fluxo de ideias.')
        check(current,'Ideia nao encontrada.',404);ideaAccess(actor,current as unknown as Idea)
        check(!(current as unknown as Idea).historical&&!(current as unknown as Idea).annualApproval,'Ideia histórica não pode ser removida; preserve a rastreabilidade.');rows.splice(rows.indexOf(current),1);return {id:body.id}
      }
      if(collection==='squads')permission(role,'canEditAllSquads')
      else if(collection==='notifications')permission(role,'canManageUsers')
      else if(collection==='monthlySavings'||collection==='mbi')permission(role,'canValidateSaving')
      else {
        permission(role,'canCreateIdea');if(current?.squadId)scope(actor,String(current.squadId))
        const squadId=String(value?.squadId??current?.squadId??'')
        check(snapshotSquadExists(db,squadId),'Selecione um Squad válido.');scope(actor,squadId)
        for(const [field,records] of [['ideaId',db.snapshot.ideas],['meetingId',db.snapshot.meetings]] as const){
          const id=value?.[field]??current?.[field]
          if(id)check(records.some(record=>record.id===id&&record.squadId===squadId),'Vínculo deve pertencer ao mesmo Squad.')
        }
      }
      if(method==='POST'){check(value&&typeof value.id==='string','Registro deve conter id.');check(!rows.some(row=>row.id===value.id),'ID duplicado.',409);rows.unshift(value)
        if(collection==='meetings'){const meeting=value as unknown as AppSnapshot['meetings'][number];notify(db.snapshot,{title:'Reunião agendada',message:`${meeting.title} foi agendada para ${meeting.date}.`,type:'info',squadId:meeting.squadId,href:`/meetings/${meeting.id}`})}
        if(collection==='actions'){const action=value as unknown as ProgramAction;notify(db.snapshot,{title:'Nova ação',message:action.description,type:'info',squadId:action.squadId,href:'/actions'});const alert=dueAlert(action);if(alert)db.snapshot.notifications.unshift(alert)}
        return value}
      check(current,'Registro nao encontrado.',404)
      if(method==='DELETE'){rows.splice(rows.indexOf(current),1);return {id:body.id}}
      check(value&&(!value.id||value.id===body.id),'ID nao pode ser alterado.')
      const previousStatus=current.status,previousDueDate=current.dueDate
      Object.assign(current,value)
      if(collection==='actions'){
        const action=current as unknown as ProgramAction
        if(previousStatus!==action.status)notify(db.snapshot,{title:'Status da ação atualizado',message:`${action.description}: ${action.status}.`,type:'info',squadId:action.squadId,href:'/actions'})
        if(previousDueDate!==action.dueDate){const alert=dueAlert(action);if(alert&&!db.snapshot.notifications.some(item=>item.id===alert.id))db.snapshot.notifications.unshift(alert)}
      }
      return current
    })
  }
  rpc(actor:Profile,method:string,args:unknown[]){
    const role=actor.role
    const readOnly=['users.audit','getSnapshot','getIdeaEvidence','listImportHistory','getResetPreview','previewImport','downloadGeneratedReport','mce.load','getPartVolumeCatalog','searchPartVolumeParts','getPartVolumeData','previewPartVolumeImport','studio.listParticipants','studio.searchParticipants','studio.findEmployees','studio.listPackageRevisions','studio.getPackageRevision']
    if(method==='cleanup.preview')return this.previewOperationalCleanup(actor)
    if(method==='cleanup.apply')return this.cleanOperationalData(actor,z.object({revision:z.number().int(),hash:z.string().length(64)}).parse(args[0]))
    return this.run(!readOnly.includes(method)&&!['history.load','history.preview','history.annualSummary','history.previewApproval'].includes(method),async db=>{
      const snapshot=db.snapshot
      switch(method){
        case 'history.load': {
          permission(role,'canImportData')
          const state=db.ideaHistory??emptyIdeaHistory()
          return {state,preview:state.source?reconcileHistoricalSource(state.source,snapshot):null}
        }
        case 'history.stage': {
          permission(role,'canImportData')
          const input=z.object({fileName:text,data:z.string().min(1).max(16_000_000),expectedRevision:z.number().int().nonnegative()}).parse(args[0])
          const state=db.ideaHistory??=emptyIdeaHistory()
          check(state.revision===input.expectedRevision,'Preparação alterada por outro usuário. Recarregue.',409)
          const bytes=Buffer.from(input.data,'base64'),hash=createHash('sha256').update(bytes).digest('hex')
          if(state.source?.hash===hash)return {state,preview:reconcileHistoricalSource(state.source,snapshot)}
          check(!state.source,'Já existe uma fonte em preparação. Preserve a conciliação existente; uma nova versão exige revisão explícita.',409)
          state.source=await readHistoricalWorkbook(bytes,input.fileName,hash)
          await writeFile(this.file+'.source-'+hash+'.xlsx',bytes,'binary')
          state.revision++;state.audit.push({at:new Date().toISOString(),actor:actor.name,action:'source_staged',detail:hash})
          return {state,preview:reconcileHistoricalSource(state.source,snapshot)}
        }
        case 'history.resolvePerson': {
          permission(role,'canImportData')
          const input=z.object({expectedRevision:z.number().int(),originalName:text,originalPersonId:z.string().optional(),profileId:z.string(),rows:z.array(z.number().int().positive()).optional(),successor:z.boolean(),reason:text}).parse(args[0])
          const state=db.ideaHistory??=emptyIdeaHistory()
          check(state.revision===input.expectedRevision,'Preparação alterada por outro usuário. Recarregue.',409)
          const person=snapshot.profiles.find(p=>p.id===input.profileId)
          check(!input.profileId||person?.active&&person.role==='SQUAD_MEMBER','Selecione participante ativo.')
          check(!input.successor||person,'Sucessor deve ter cadastro ativo.')
          check(!input.rows?.length||input.rows.every(row=>state.source?.rows.some(r=>r.row===row&&normalizeHistoricalName(r.cells[7])===normalizeHistoricalName(input.originalName))),'Linhas fora da grafia selecionada.')
          check(!input.originalPersonId||snapshot.profiles.some(p=>p.id===input.originalPersonId)||state.rosters.some(r=>r.memberships.some(m=>m.personId===input.originalPersonId)),'Pessoa original não encontrada na composição ou cadastro.')
          check(!state.approvals.length,'Sucessões já usadas em aprovação estão congeladas; revisão exige versionamento explícito.',409)
          state.resolutions=[...state.resolutions.filter(r=>normalizeHistoricalName(r.originalName)!==normalizeHistoricalName(input.originalName)||JSON.stringify(r.rows??[])!==JSON.stringify(input.rows??[])),{originalName:input.originalName,originalPersonId:input.successor?input.originalPersonId:person?.id,profileId:person?.id,rows:input.rows,successor:input.successor,reason:input.reason}]
          for(const idea of snapshot.ideas.filter(i=>i.historical&&normalizeHistoricalName(i.historical.originalResponsible)===normalizeHistoricalName(input.originalName)&&(!input.rows?.length||i.historical!.rows.every(row=>input.rows!.includes(row)))&&(input.rows?.length||!state.resolutions.some(r=>r.rows?.length&&normalizeHistoricalName(r.originalName)===normalizeHistoricalName(input.originalName)&&i.historical!.rows.every(row=>r.rows!.includes(row)))))){
            idea.owner=person?.name??input.originalName;idea.historical!.ownerProfileId=person?.id
            idea.historical!.successor=input.successor&&person?{profileId:person.id,reason:input.reason,actor:actor.name,at:new Date().toISOString()}:undefined
          }
          state.revision++;state.audit.push({at:new Date().toISOString(),actor:actor.name,action:input.successor?'successor_assigned':'person_linked',detail:JSON.stringify(input)})
          return null
        }
        case 'history.preview': {
          permission(role,'canImportData')
          const state=db.ideaHistory??emptyIdeaHistory();check(state.source,'Carregue a planilha primeiro.')
          return reconcileHistoricalSource(state.source,snapshot)
        }
        case 'history.importPendingBatch': {
          permission(role,'canImportData')
          const input=z.object({expectedRevision:z.number().int()}).parse(args[0])
          const state=db.ideaHistory??emptyIdeaHistory()
          check(state.source,'Carregue a planilha primeiro.')
          check(state.revision===input.expectedRevision,'Preparação alterada por outro usuário. Recarregue.',409)
          check(snapshot.ideas.every(i=>i.historical?.sourceHash===state.source!.hash),'Há ideias de outra fonte. Faça a limpeza antes da carga em lote.',409)
          if(!snapshot.squads.some(s=>s.id==='squad-pending')){
            snapshot.squads.push({id:'squad-pending',name:'Squad pendente',leader:'',members:[],departments:[],target:0,saving:0,ideasCount:0,approvedCount:0,implementedCount:0,meetingsCount:0,openActions:0,performance:0})
          }
          const ideas=buildPendingHistoricalIdeas(state.source,snapshot,actor.name,new Date().toISOString(),randomUUID)
          if(!ideas.length)return {imported:0,pending:0,total:snapshot.ideas.length}
          await writeFile(this.file+'.before-historical-batch-'+state.source.hash+'.bak',JSON.stringify(db,null,2),{encoding:'utf8',flag:'wx'}).catch(error=>{if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error})
          snapshot.ideas.push(...ideas)
          state.revision++;state.audit.push({at:new Date().toISOString(),actor:actor.name,action:'pending_batch_imported',detail:JSON.stringify({sourceHash:state.source.hash,ideas:ideas.length,rows:state.source.rows.length})})
          return {imported:ideas.length,pending:ideas.filter(i=>i.historical?.pendingFields?.length).length,total:snapshot.ideas.length}
        }
        case 'history.commitGroup': {
          permission(role,'canImportData')
          const input=z.object({expectedRevision:z.number().int(),decision:z.object({key:text,rows:z.array(z.number().int().positive()).min(1),title:text,status:z.enum(['LI1','LI2','LI3','LI4','LI5','LI6']),type:z.enum(['Package','Parts','Process']),squadId:text,originYear:z.number().int().min(2000).max(2100).nullable(),originSquadId:z.string().optional(),annualSaving:z.number().finite().nonnegative().nullable(),savingMethod:z.enum(['repeated_total','per_pn_sum','manual_total']).optional(),responsibleName:text,approvedAt:z.string().optional(),reason:text})}).parse(args[0])
          const state=db.ideaHistory??=emptyIdeaHistory();check(state.source,'Carregue a planilha primeiro.')
          check(state.revision===input.expectedRevision,'Preparação alterada por outro usuário. Recarregue.',409)
          const prior=snapshot.ideas.find(i=>i.historical?.sourceHash===state.source!.hash&&i.historical.rows.length===input.decision.rows.length&&i.historical.rows.every(r=>input.decision.rows.includes(r)))
          if(prior)return prior
          check(!input.decision.approvedAt||validDate(input.decision.approvedAt),'Data de aprovação inválida.')
          const idea=buildHistoricalIdea(state.source,input.decision,state.resolutions,snapshot,actor.name,new Date().toISOString(),randomUUID())
          await writeFile(this.file+'.before-historical-'+state.source.hash+'.bak',JSON.stringify(db,null,2),{encoding:'utf8',flag:'wx'}).catch(error=>{if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error})
          snapshot.ideas.push(idea);state.decisions.push(input.decision)
          state.revision++;state.audit.push({at:new Date().toISOString(),actor:actor.name,action:'group_imported',detail:JSON.stringify({ideaId:idea.id,decision:input.decision})})
          return idea
        }
        case 'history.saveRoster': {
          permission(role,'canImportData')
          const input=z.object({expectedRevision:z.number().int(),year:z.number().int(),referenceDate:text,reason:text,memberships:z.array(z.object({personId:text,name:z.string().optional(),squadId:text})).max(1000),targets:z.array(z.object({squadId:text,value:z.number().finite().nonnegative()})).max(100)}).parse(args[0])
          const state=db.ideaHistory??=emptyIdeaHistory()
          check(state.revision===input.expectedRevision,'Preparação alterada por outro usuário. Recarregue.',409)
          check(!state.rosters.some(r=>r.year===input.year),'Composição já homologada. Preserve a versão histórica; revisão exige nova regra.',409)
          const roster:YearRoster={...input,version:randomUUID(),createdAt:new Date().toISOString(),actor:actor.name}
          validateRoster(roster,snapshot.profiles,snapshot.squads)
          state.rosters.push(roster);state.revision++;state.audit.push({at:roster.createdAt,actor:actor.name,action:'roster_confirmed',detail:JSON.stringify(roster)})
          return roster
        }
        case 'history.previewApproval':
        case 'history.approve': {
          permission(role,'canApproveIdea')
          const input=z.object({expectedRevision:z.number().int(),ideaId:text,approvedAt:text,amount:z.number().finite().nonnegative(),originSquadId:text}).parse(args[0])
          const state=db.ideaHistory??emptyIdeaHistory()
          check(state.revision===input.expectedRevision,'Preparação alterada por outro usuário. Recarregue.',409)
          const idea=snapshot.ideas.find(i=>i.id===input.ideaId);check(idea,'Ideia não encontrada.',404)
          const approval=calculateAnnualApproval({...input,idea,state,profiles:snapshot.profiles,actor:actor.name,now:new Date().toISOString(),id:randomUUID()})
          if(method==='history.previewApproval')return approval
          db.ideaHistory=state
          await writeFile(this.file+'.before-approval-'+randomUUID()+'.bak',JSON.stringify(db,null,2),'utf8')
          state.approvals.push(approval);idea.annualApproval=approval;idea.status='Aprovadas (LI4)';idea.approvedSaving=approval.amount
          idea.history.push({id:randomUUID(),status:idea.status,date:approval.approvedAt,author:actor.name,note:`Aprovação ${approval.year}; origem Squad ${input.originSquadId}/2026; repartida entre ${approval.shares.length} squads. Regra ${approval.rule}.`})
          state.revision++;state.audit.push({at:approval.recordedAt,actor:actor.name,action:'annual_approval',detail:JSON.stringify(approval)})
          return approval
        }
        case 'history.annualSummary': {
          permission(role,'canImportData')
          return annualCreditSummary(db.ideaHistory??emptyIdeaHistory(),z.number().int().min(2000).max(2100).parse(args[0]))
        }
        case 'getSnapshot':return scopeSnapshot({...snapshot,notifications:snapshot.notifications.filter(item=>!demoNotificationIds.has(item.id)),ideas:snapshot.ideas.map(i=>i.historical?.ownerProfileId?{...i,owner:snapshot.profiles.find(p=>p.id===i.historical?.ownerProfileId)?.name??i.owner}:i),annualCredits:db.ideaHistory?.rosters.length?annualCreditSummary(db.ideaHistory,new Date().getFullYear()):undefined,squads:applyParticipantSquads(projectHistoricalSquads(snapshot),db.participants)},actor)
        case 'notifications.markRead':{
          const ids=z.array(z.string().min(1)).max(500).parse(args[0])
          for(const item of snapshot.notifications)if(ids.includes(item.id)&&!demoNotificationIds.has(item.id)&&canReadNotification(actor,item)&&!item.read){item.readBy??=[];if(!item.readBy.includes(actor.id))item.readBy.push(actor.id)}
          return null
        }
        case 'users.save':{
          permission(role,'canManageUsers')
          let value:ReturnType<typeof validateUser>
          try{value=validateUser(args[0],snapshot.profiles,snapshot.squads.map(s=>s.id),actor)}
          catch(error){if(error instanceof z.ZodError)throw error;throw new HttpError(400,error instanceof Error?error.message:'Cadastro de usuário inválido.')}
          const previous=snapshot.profiles.find(p=>p.id===value.id)
          const profile={...previous,...value,id:previous?.id??randomUUID()}
          snapshot.profiles=[...snapshot.profiles.filter(p=>p.id!==profile.id),profile]
          const participant=db.participants.find(p=>p.profileId===profile.id)
            ??db.participants.find(p=>!p.profileId&&Boolean(p.hmc)&&(p.hmc===profile.username||p.hmc===previous?.username))
            ??db.participants.find(p=>!p.profileId&&p.name.toLocaleLowerCase()===profile.name.toLocaleLowerCase())
          if(participant){
            Object.assign(participant,{profileId:profile.id,name:profile.name,department:profile.department,active:profile.active&&profile.role==='SQUAD_MEMBER',isScrumMaster:profile.role==='SQUAD_MEMBER'&&profile.programFunction==='Scrum Master'})
            if(profile.role==='SQUAD_MEMBER'&&profile.squadId)Object.assign(participant,{squadId:profile.squadId,squadCode:profile.squadId.replace('squad-','').padStart(2,'0')})
          }
          ;(db.userAudit??=[]).unshift({id:randomUUID(),actorId:actor.id,userId:profile.id,at:new Date().toISOString(),action:previous?'updated':'created',before:previous??null,after:profile})
          return profile
        }
        case 'users.audit':permission(role,'canManageUsers');return (db.userAudit??[]).filter(e=>!args[0]||e.userId===args[0])
        case 'studio.listParticipants':return db.participants.filter(p=>role!=='SQUAD_MEMBER'||p.squadId===actor.squadId)
        case 'studio.searchParticipants':return searchPackageParticipants(String(args[0]),8,db.participants.filter(p=>role!=='SQUAD_MEMBER'||p.squadId===actor.squadId))
        case 'studio.updateParticipantSquad':{
          permission(role,'canEditAllSquads');const person=db.participants.find(p=>p.id===args[0]);check(person,'Participante nao encontrado.',404);check(typeof args[1]==='string'&&/^0[1-8]$/.test(args[1]),'Squad invalido.');Object.assign(person,{squadCode:args[1],squadId:`squad-${Number(args[1])}`,sourceVersion:`${person.sourceVersion.split('/')[0]}/${randomUUID()}`});return person
        }
        case 'studio.findEmployees':return db.employees.filter(e=>e.active&&(role==='ADMIN'||e.profileId===actor.id)&&`${e.name} ${e.hmc}`.toLowerCase().includes(String(args[0]).toLowerCase())).slice(0,50)
        case 'studio.importEmployees':permission(role,'canEditAllSquads');db.employees=z.array(z.object({id:text,name:text,departmentCode:text,department:text,squadId:text,squadCode:text,active:z.boolean(),hmc:z.string().nullable(),sourceVersion:text}).passthrough()).parse(args[0]);return null
        case 'studio.linkEmployee':{
          permission(role,'canManageUsers');const person=db.employees.find(e=>e.hmc===args[0]);check(person,'Colaborador nao encontrado.');check(snapshot.profiles.some(p=>p.id===args[1]),'Perfil nao encontrado.');person.profileId=String(args[1]);return null
        }
        case 'studio.savePackageRevision':return this.packageRevision(db,actor,args[0] as {data:unknown;context:PackageContext;idempotencyKey:string})
        case 'studio.listPackageRevisions':return db.packageRevisions.filter(r=>role!=='SQUAD_MEMBER'||r.beneficiary.squadId===actor.squadId).filter(r=>args[0]?r.ideaId===args[0]:r.userId===actor.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
        case 'studio.getPackageRevision':{const revision=db.packageRevisions.find(r=>r.id===args[0]);check(revision,'Revisao nao encontrada.',404);scope(actor,revision.beneficiary.squadId);check(revision.ideaId||revision.userId===actor.id,'Revisao privada.',403);return revision}
        case 'studio.copyPackageSaving':{
          const revision=db.packageRevisions.find(r=>r.id===args[0]);check(revision?.ideaId,'Revisao deve estar vinculada a uma ideia.');const idea=snapshot.ideas.find(i=>i.id===revision.ideaId);check(idea,'Ideia nao encontrada.');ideaAccess(actor,idea);check(revision.result.annualSaving>=0,'Estimativa invalida.');Object.assign(idea,{expectedSaving:revision.result.annualSaving,expectedSavingKnown:true,packageRevisionId:revision.id});return null
        }
        case 'studio.createStudioIdea':{
          permission(role,'canCreateIdea');const input=args[0] as IdeaSubmission;const prior=db.submissions[`${actor.id}:${input.idempotencyKey}`];if(prior)return snapshot.ideas.find(i=>i.id===prior)
          const person=input.participant??db.participants.find(p=>p.id===input.employeeId);const draft=draftSchema.parse({...input.draft,squadId:person?.squadId??input.draft.squadId,status:'Brainstorm (LI1)',approvedSaving:0,actualSaving:0,forecastSaving:0});scope(actor,draft.squadId);check(!draft.historical&&!draft.annualApproval&&!draft.origin,'Metadados históricos exigem importação homologada.');check(snapshot.squads.some(s=>s.id===draft.squadId),'Squad nao encontrado.')
          const ownerName=person?.name??draft.owner
          const ownerProfileId=db.participants.find((candidate)=>candidate.id===person?.id)?.profileId??resolveOwnerProfileId(snapshot,draft.squadId,ownerName)
          const idea={...draft,origin:{year:new Date().getFullYear(),squadId:draft.squadId,recordedAt:new Date().toISOString()},id:randomUUID(),creator:actor.name,owner:ownerName,ownerProfileId,comments:0,attachments:0,history:[]} as Idea;snapshot.ideas.unshift(idea)
          if(input.package){const revision=this.packageRevision(db,actor,{...input.package,context:{...input.package.context,ideaId:idea.id}});idea.packageRevisionId=revision.id;idea.expectedSaving=Math.max(0,revision.result.annualSaving);idea.expectedSavingKnown=revision.result.annualSaving>=0}
          db.submissions[`${actor.id}:${input.idempotencyKey}`]=idea.id
          notify(snapshot,{title:'Nova ideia',message:idea.title,type:'info',squadId:idea.squadId,href:`/ideas/${idea.id}`})
          return idea
        }
        case 'createIdea': {
          permission(role,'canCreateIdea')
          const draft=draftSchema.parse(args[0]);scope(actor,draft.squadId)
          check(draft.createdAt,'Informe a data de criação.');check(!draft.historical&&!draft.annualApproval&&!draft.origin,'Metadados históricos exigem importação homologada.')
          check(snapshot.squads.some(s=>s.id===draft.squadId),'Squad nao encontrado.')
          if(!hasPermission(role,'canApproveIdea'))check(!['Aprovadas (LI4)','Implementadas (LI5)','Rejeitadas (LI6)'].includes(draft.status),'Aprovacao exige gestor.',403)
          if(!hasPermission(role,'canValidateSaving'))check(!draft.approvedSaving&&!draft.actualSaving&&!draft.forecastSaving,'Valores financeiros aprovados exigem gestor.',403)
          check(!draft.mbiId||!snapshot.ideas.some(i=>i.mbiId===draft.mbiId),'MBI ja utilizado.',409)
          const idea={...draft,origin:{year:new Date().getFullYear(),squadId:draft.squadId,recordedAt:new Date().toISOString()},id:randomUUID(),creator:actor.name,ownerProfileId:resolveOwnerProfileId(snapshot,draft.squadId,draft.owner),comments:0,attachments:0,history:[{id:randomUUID(),status:draft.status,date:new Date().toISOString(),author:actor.name,note:'Ideia criada no sandbox LAN.'}]} as Idea
          snapshot.ideas.unshift(idea)
          notify(snapshot,{title:'Nova ideia',message:idea.title,type:'info',squadId:idea.squadId,href:`/ideas/${idea.id}`})
          return idea
        }
        case 'updateIdea':{
          const id=text.parse(args[0]),idea=snapshot.ideas.find(i=>i.id===id);check(idea,'Ideia nao encontrada.',404);ideaAccess(actor,idea)
          const changes=z.record(z.unknown()).parse(args[1]);check(!changes.id||changes.id===id,'ID nao pode ser alterado.')
          check(!['historical','annualApproval','origin','ownerProfileId'].some(key=>Object.hasOwn(changes,key)),'Metadados de autoria são gerenciados pelo servidor.')
          const next=draftSchema.parse({...idea,...changes}) as unknown as Idea;scope(actor,next.squadId)
          if(idea.annualApproval)check((next.status===idea.status||idea.status==='Aprovadas (LI4)'&&next.status==='Implementadas (LI5)')&&next.approvedSaving===idea.approvedSaving,'Aprovação anual congelada; alteração exige estorno homologado.')
          if(idea.historical&&['Aprovadas (LI4)','Implementadas (LI5)'].includes(idea.status))check(next.status===idea.status||idea.status==='Aprovadas (LI4)'&&next.status==='Implementadas (LI5)','Reabertura de aprovação histórica exige estorno homologado.')
          if((idea.historical||idea.origin?.year===2026&&new Date().getFullYear()>=2027)&&['Brainstorm (LI1)','Registrada (LI2)','Com Saving Estimado (LI3)'].includes(idea.status))check(!['Aprovadas (LI4)','Implementadas (LI5)'].includes(next.status),'Use a aprovação anual para validar composição e rateio.')
          check(snapshot.squads.some(s=>s.id===next.squadId),'Squad nao encontrado.')
          check(!next.mbiId||!snapshot.ideas.some(i=>i.id!==id&&i.mbiId===next.mbiId),'MBI ja utilizado.',409)
          if(next.status!==idea.status&&(['Aprovadas (LI4)','Implementadas (LI5)','Rejeitadas (LI6)'].includes(next.status)||['Aprovadas (LI4)','Implementadas (LI5)','Rejeitadas (LI6)'].includes(idea.status)))permission(role,'canApproveIdea')
          if(['approvedSaving','actualSaving','forecastSaving'].some(key=>changes[key]!==undefined&&changes[key]!==idea[key as keyof Idea]))permission(role,'canValidateSaving')
          next.id=idea.id;next.creator=idea.creator;next.ownerProfileId=next.owner===idea.owner&&next.squadId===idea.squadId?idea.ownerProfileId:resolveOwnerProfileId(snapshot,next.squadId,next.owner);next.attachments=idea.attachments;next.comments=idea.comments;next.history=idea.history
          const statusChanged=next.status!==idea.status
          if(statusChanged)next.history=[...idea.history,{id:randomUUID(),status:next.status,date:new Date().toISOString(),author:actor.name,note:'Status atualizado no sandbox LAN.'}]
          Object.assign(idea,next)
          if(statusChanged)notify(snapshot,{title:'Status da ideia atualizado',message:`${idea.title}: ${idea.status}.`,type:'info',squadId:idea.squadId,href:`/ideas/${idea.id}`})
          return idea
        }
        case 'getIdeaEvidence':{const idea=snapshot.ideas.find(i=>i.id===args[0]);check(idea,'Ideia nao encontrada.',404);check(canReadIdea(actor,idea),'Sem acesso ao Squad desta ideia.',403);return Object.fromEntries(db.evidence.filter(e=>e.ideaId===args[0]).map(e=>[e.kind,{...e,previewUrl:`/api/local-db/files/${e.id}`}]))}
        case 'saveIdeaEvidence':{
          const idea=snapshot.ideas.find(i=>i.id===args[0]);check(idea,'Ideia nao encontrada.',404);ideaAccess(actor,idea)
          const changes=z.record(z.unknown()).parse(args[1])
          for(const kind of ['before','after'] as const){
            if(changes[kind]===undefined)continue
            const prior=db.evidence.find(e=>e.ideaId===idea.id&&e.kind===kind)
            if(prior){db.evidence.splice(db.evidence.indexOf(prior),1);delete db.files[prior.id]}
            if(changes[kind]===null)continue
            const file=z.object({data:z.string().max(12_000_000),name:text,mimeType:z.enum(['image/jpeg','image/png','image/webp'])}).parse(changes[kind])
            const id=randomUUID();db.files[id]={data:file.data,mimeType:file.mimeType};db.evidence.push({id,ideaId:idea.id,kind,fileName:file.name,storagePath:id,mimeType:file.mimeType,sizeBytes:Buffer.from(file.data,'base64').length,createdAt:new Date().toISOString()})
          }
          idea.attachments=db.evidence.filter(e=>e.ideaId===idea.id).length
          return Object.fromEntries(db.evidence.filter(e=>e.ideaId===idea.id).map(e=>[e.kind,{...e,previewUrl:`/api/local-db/files/${e.id}`}]))
        }
        case 'createGeneratedReport':{
          permission(role,'canExportReports');const input=args[0] as {name:string;filters:ReportFilterRequest}
          const report:GeneratedReport={id:randomUUID(),name:text.parse(input.name),type:input.filters.type,filters:input.filters,status:'generating',generatedBy:actor.id,generatedByName:actor.name,mimeType:'application/pdf',createdAt:new Date().toISOString()}
          snapshot.generatedReports.unshift(report);return report
        }
        case 'completeGeneratedReport':case 'failGeneratedReport':{
          permission(role,'canExportReports');const report=snapshot.generatedReports.find(r=>r.id===args[0]);check(report,'Relatorio nao encontrado.',404)
          if(method==='failGeneratedReport'){report.status='failed';report.error=String(args[1]);return report}
          const file=z.object({data:z.string().max(12_000_000),mimeType:z.literal('application/pdf')}).parse(args[2]);db.files[report.id]=file
          Object.assign(report,{status:'completed',fileName:text.parse(args[1]),filePath:report.id,sizeBytes:Buffer.from(file.data,'base64').length,completedAt:new Date().toISOString()});return report
        }
        case 'downloadGeneratedReport': {permission(role,'canExportReports');const report=args[0] as GeneratedReport;check(db.files[report.id],'Arquivo nao encontrado.',404);return db.files[report.id]}
        case 'previewImport':permission(role,'canImportData');return previewLocalImport(snapshot,db.importPayload,args[0] as ProgramImportPayload)
        case 'commitImport':{
          permission(role,'canImportData');const request=args[0] as ImportCommitRequest
          check(!db.ideaHistory?.source,'Use a conciliação histórica: a importação genérica não preserva seus vínculos e decisões.')
          const preview=previewLocalImport(snapshot,db.importPayload,request.payload);check(!preview.issues.some(i=>i.severity==='error'),'Importacao contem erros.')
          check(request.warningsAccepted||!preview.issues.some(i=>i.severity==='warning'),'Confirme os avisos da importacao.')
          db.importPayload=mergeImportPayload(db.importPayload,request.payload);db.snapshot=buildSnapshotFromImport(snapshot,db.importPayload)
          const job:ImportJob={id:randomUUID(),fileName:request.fileName,fileHash:request.fileHash,status:'completed',totalRows:preview.totalRows,insertedRows:Object.values(preview.inserts).reduce((a,b)=>a+b,0),updatedRows:Object.values(preview.updates).reduce((a,b)=>a+b,0),warningCount:request.warningCount??0,createdByName:actor.name,createdAt:new Date().toISOString(),completedAt:new Date().toISOString()};db.imports.unshift(job);return job
        }
        case 'listImportHistory':permission(role,'canImportData');return db.imports
        case 'getResetPreview':permission(role,'canResetTestData');return {enabled:true,counts:counts(db)}
        case 'mce.load':return role==='SQUAD_MEMBER'?scopeMce(snapshot.mce??emptyMceState(),new Set(snapshot.ideas.filter(i=>canReadIdea(actor,i)).map(i=>i.id))):snapshot.mce??emptyMceState()
        case 'mce.configure':{
          permission(role,'canValidateSaving');const c=args[0] as MceConfiguration;const errors=validateConfiguration(c);check(!errors.length,errors.join(' '));check(snapshot.ideas.some(i=>i.id===c.ideaId),'Ideia nao encontrada.')
          const state=snapshot.mce??=emptyMceState();const closed=new Set(state.closures.filter(c=>c.status==='closed').map(c=>c.month))
          state.configurations=[...state.configurations.filter(row=>row.ideaId!==c.ideaId),c]
          state.forecasts=[...state.forecasts.filter(f=>f.ideaId!==c.ideaId||closed.has(f.month)),...generateForecasts(c).filter(f=>!closed.has(f.month))]
          state.actuals=state.actuals.filter(a=>a.ideaId!==c.ideaId||closed.has(a.month))
          for(const month of new Set(state.forecasts.filter(f=>f.ideaId===c.ideaId&&!closed.has(f.month)).map(f=>f.month))){const old=state.closures.find(c=>c.month===month);state.closures=state.closures.filter(c=>c.month!==month);state.closures.push({month,status:'draft',revision:(old?.revision??0)+1,closedAt:null,closedBy:null,updatedAt:new Date().toISOString()})}
          state.events.unshift({id:randomUUID(),month:null,ideaId:c.ideaId,action:'configuration_saved',actor:actor.name,at:new Date().toISOString(),reason:''});return null
        }
        case 'mce.saveMonth':{
          permission(role,'canValidateSaving');const request=args[0] as MceSaveMonthRequest;const state=snapshot.mce??=emptyMceState();const closure=state.closures.find(c=>c.month===request.month)
          check(/^\d{4}-(0[1-9]|1[0-2])-01$/.test(request.month),'Mes invalido.');check(closure?.status!=='closed','Mes fechado.',409);check((closure?.revision??0)===request.expectedRevision,'Mes alterado por outro usuario. Recarregue.',409)
          const forecasts=state.forecasts.filter(f=>f.month===request.month),ids=new Set(request.entries.map(e=>e.ideaId));check(ids.size===request.entries.length,'Entradas duplicadas.')
          if(request.close)check(forecasts.length>0&&forecasts.every(f=>ids.has(f.ideaId)),'Todas as ideias precisam de resolucao para fechar.')
          const actuals=request.entries.map(entry=>{const f=forecasts.find(f=>f.ideaId===entry.ideaId);check(f,'Forecast nao encontrado.');return calculateActual(f,entry)})
          state.actuals=[...state.actuals.filter(a=>a.month!==request.month),...actuals];const now=new Date().toISOString()
          state.closures=[...state.closures.filter(c=>c.month!==request.month),{month:request.month,status:request.close?'closed':'draft',revision:request.expectedRevision+1,closedAt:request.close?now:null,closedBy:request.close?actor.name:null,updatedAt:now}]
          state.events.unshift({id:randomUUID(),month:request.month,ideaId:null,action:request.close?'month_closed':'month_saved',actor:actor.name,at:now,reason:''});return null
        }
        case 'mce.reopen':{
          permission(role,'canValidateSaving');const [month,reason,revision]=args;check(typeof reason==='string'&&reason.trim().length>=5,'Informe uma justificativa de pelo menos cinco caracteres.')
          const state=snapshot.mce??=emptyMceState(),closure=state.closures.find(c=>c.month===month);check(closure?.status==='closed','Mes nao esta fechado.');check(closure.revision===revision,'Mes alterado por outro usuario.',409)
          Object.assign(closure,{status:'draft',revision:closure.revision+1,closedAt:null,closedBy:null,updatedAt:new Date().toISOString()});state.events.unshift({id:randomUUID(),month:String(month),ideaId:null,action:'month_reopened',actor:actor.name,at:new Date().toISOString(),reason});return null
        }
        case 'getPartVolumeCatalog':permission(role,'partVolume.view');return {years:[...new Set(db.volume.filter(p=>p.job.kind==='bp').map(p=>p.job.year!))].sort((a,b)=>b-a),rules:db.volumeRules,imports:db.volume.map(p=>p.job).sort((a,b)=>b.importedAt.localeCompare(a.importedAt))}
        case 'searchPartVolumeParts':{permission(role,'partVolume.view');const q=String(args[0]).trim();const p=[...db.volume].reverse().find(p=>p.job.kind==='ppl');return !q?[]:p?.parts.filter(row=>row.searchKey.includes(normalizePartNumber(q))||normalizeValue(row.partName).includes(normalizeValue(q))).slice(0,20)??[]}
        case 'getPartVolumeData':{
          permission(role,'partVolume.view');const ppl=[...db.volume].reverse().find(p=>p.job.kind==='ppl'),bp=[...db.volume].reverse().find(p=>p.job.kind==='bp'&&p.job.year===args[1]);const part=ppl?.parts.find(p=>p.id===args[0]);check(part&&ppl,'Peca nao encontrada.',404)
          return {part,rules:db.volumeRules,imports:[ppl.job,...(bp?[bp.job]:[])],configurations:ppl.configurations,applications:ppl.applications.filter(a=>a.partId===part.id),businessPlan:bp?.businessPlan??[]}
        }
        case 'previewPartVolumeImport':case 'importPartVolume':{
          const payload=args[0] as PartVolumeImportPayload;permission(role,payload.job.kind==='ppl'?'partVolume.importPpl':'partVolume.importBusinessPlan');const errors=validatePayload(payload).errors;check(!errors.length,errors.join(' '))
          const old=db.volume.find(p=>p.job.fileHash===payload.job.fileHash)
          if(method==='previewPartVolumeImport')return {inserts:old?0:payload.job.rowCount,updates:old?payload.job.rowCount:0}
          if(old)return old.job;payload.job.importedAt=new Date().toISOString();db.volume.push(payload);return payload.job
        }
        case 'savePartVolumeMapping':{permission(role,'partVolume.manageRules');const rule=args[0] as PartVolumeMappingRule;validateMapping(rule);db.volumeRules=[...db.volumeRules.filter(r=>r.id!==rule.id),{...rule,updatedAt:new Date().toISOString()}];return null}
        default:throw new HttpError(404,'Operacao nao encontrada.')
      }
    })
  }
  private packageRevision(db:Database,actor:Profile,input:{data:unknown;context:PackageContext;idempotencyKey:string}):PackageRevision{
    const role=actor.role
    permission(role,'canCreateIdea');validatePackageContext(input.context)
    const data=packageSchema.parse(input.data),person=input.context.participant??db.participants.find(p=>p.id===input.context.employeeId)
    check(person,'Selecione um participante.');scope(actor,person.squadId);check(data.name===person.name&&data.hmc===(person.hmc??''),'Identificacao do participante inconsistente.')
    if(input.context.ideaId){const idea=db.snapshot.ideas.find(i=>i.id===input.context.ideaId);check(idea&&idea.type==='Package','Ideia Package nao encontrada.');ideaAccess(actor,idea)}
    const prior=db.packageRevisions.find(r=>r.userId===actor.id&&r.idempotencyKey===input.idempotencyKey);if(prior)return prior
    const beneficiary:EmployeeLink={...person,departmentCode:person.department,active:true}
    const revision:PackageRevision={id:randomUUID(),userId:actor.id,idempotencyKey:text.parse(input.idempotencyKey),ideaId:input.context.ideaId,createdAt:new Date().toISOString(),data,context:input.context,result:calculate(data),beneficiary,revision:db.packageRevisions.filter(r=>r.userId===actor.id).length+1,templateVersion:packageManifest.version,calculationVersion:packageManifest.calculationVersion,classification:'technical-estimate'}
    db.packageRevisions.push(revision);return revision
  }
}

async function body(req:IncomingMessage){
  check(req.headers['content-type']?.split(';')[0]==='application/json','Use application/json.',415)
  const chunks:Buffer[]=[];let size=0
  for await(const chunk of req){size+=chunk.length;check(size<=16*1024*1024,'Requisicao excede 16 MB.',413);chunks.push(Buffer.from(chunk))}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown}catch{throw new HttpError(400,'JSON invalido.')}
}
export function localDbPlugin(root:string,enabled:boolean,secureCookies=false):Plugin{
  const db=new LocalDatabase(join(root,'src/mocks/local-db.json'),join(root,'src/mocks/seedData.json'))
  const auth=new LocalAuth(db,secureCookies)
  const clients=new Set<ServerResponse>()
  const unsubscribe=db.subscribe(revision=>{for(const client of clients)client.write(`data: ${revision}\n\n`)})
  const middleware=async(req:IncomingMessage,res:ServerResponse,next:()=>void)=>{
    const path=(req.url??'').split('?')[0]
    if(/(?:local-db\.json|seedData\.json)/i.test(decodeURIComponent(path))){res.statusCode=403;res.end();return}
    if(!path.startsWith('/api/local-db'))return next()
    res.setHeader('Cache-Control','no-store')
    const json=(data:unknown,status=200)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data??null))}
    try{
      check(path==='/api/local-db'||path.startsWith('/api/local-db/'),'Rota nao encontrada.',404)
      if(req.headers.origin)check(new URL(req.headers.origin).host===req.headers.host,'Origem nao autorizada.',403)
      if(await auth.handle(req,res,path,()=>body(req),json))return
      const actor=await auth.authenticate(req),role=actor.role
      if(path==='/api/local-db/events'&&req.method==='GET'){
        res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write('data: connected\n\n');clients.add(res)
        const expires=setTimeout(()=>res.end(),Math.max(1,(await auth.expiresAt(req))-Date.now()));const timer=setInterval(()=>{void auth.authenticate(req).then(()=>res.write(': heartbeat\n\n')).catch(()=>res.end())},20000);req.on('close',()=>{clearTimeout(expires);clearInterval(timer);clients.delete(res)});return
      }
      if(path.startsWith('/api/local-db/files/')&&req.method==='GET'){
        const id=path.slice('/api/local-db/files/'.length);const file=await db.run(false,d=>{const evidence=d.evidence.find(e=>e.id===id);if(evidence){const idea=d.snapshot.ideas.find(i=>i.id===evidence.ideaId);check(idea,'Ideia nao encontrada.',404);check(canReadIdea(actor,idea),'Sem acesso ao Squad desta ideia.',403)}else permission(role,'canExportReports');return d.files[id]});check(file,'Arquivo nao encontrado.',404)
        res.setHeader('Content-Type',file.mimeType);res.setHeader('X-Content-Type-Options','nosniff');res.end(Buffer.from(file.data,'base64'));return
      }
      if(path==='/api/local-db'&&req.method==='GET'){json(await db.rpc(actor,'getSnapshot',[]));return}
      if(path==='/api/local-db/reset'&&req.method==='POST'){await body(req);json(await db.reset(actor));return}
      if(path==='/api/local-db/rpc'&&req.method==='POST'){const input=z.object({method:text,args:z.array(z.unknown()).max(5)}).parse(await body(req));json(await db.rpc(actor,input.method,input.args));return}
      if(path==='/api/local-db'&&['POST','PUT','DELETE'].includes(req.method??'')){json(await db.mutate(actor,req.method!,await body(req)));return}
      throw new HttpError(405,'Metodo ou rota nao permitido.')
    }catch(error){json({error:error instanceof z.ZodError?'Dados invalidos: '+error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join('; '):error instanceof Error?error.message:'Falha no banco local.'},error instanceof HttpError?error.status:'status' in Object(error)?(error as {status:number}).status:error instanceof z.ZodError?400:500)}
  }
  const lock=join(root,'src/mocks/local-db.json.server.lock')
  const attach=async(server:{middlewares:{use:(handler:(req:IncomingMessage,res:ServerResponse,next:()=>void)=>void)=>unknown};httpServer?:{once:(event:string,listener:()=>void)=>unknown}|null})=>{
    if(!enabled)return
    await db.refreshActionReminders()
    const reminders=setInterval(()=>{void db.refreshActionReminders().catch(()=>undefined)},60*60*1000)
    server.httpServer?.once('close',()=>clearInterval(reminders))
    await mkdir(dirname(lock),{recursive:true})
    try {
      const pid=Number(await readFile(lock,'utf8'))
      if(pid){try{process.kill(pid,0);throw new Error('O banco local já está em uso por outro processo.')}catch(error){if((error as NodeJS.ErrnoException).code!=='ESRCH')throw error}}
      await unlink(lock)
    }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error}
    const handle=await open(lock,'wx');await handle.writeFile(String(process.pid));await handle.close()
    await db.registerManagerRoster()
    await db.reconcilePendingTypes()
    server.middlewares.use((req,res,next)=>{void middleware(req,res,next)})
    server.httpServer?.once('close',()=>{unsubscribe();for(const client of clients)client.end();void unlink(lock).catch(()=>undefined)})
  }
  return {name:'lan-shared-json',configureServer:attach,configurePreviewServer:attach,handleHotUpdate(context){if(context.file.endsWith('/mocks/local-db.json'))return []}}

}
