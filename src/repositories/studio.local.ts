import { randomUUID } from '../lib/utils/uuid'
import { localDb } from '../lib/database/localDb'
import { packageSchema } from '../lib/package/schema'
import { calculate } from '../lib/package/calculate'
import { packageManifest, sha256Bytes } from '../lib/package/manifest'
import { exportPackageInWorker } from '../lib/package/export-client'
import { isProgramManager, requireStudioWriter, validatePackageContext } from '../lib/package/authorization'
import { participantSnapshot, type PackageParticipant } from '../lib/package/participants'
import { LocalParticipantRepository } from './participants.local'
import type { EmployeeLink, IdeaSubmission, PackageContext, PackageExport, PackageRevision, StudioRepository } from '../types/studio'
import type { Idea, Profile } from '../types/domain'
import type { PackageData } from '../lib/package/schema'

export class LocalStudioRepository extends LocalParticipantRepository implements StudioRepository {
  async findEmployees(query: string, actor: Profile) {
    if(!actor.active)throw new Error('Sessão inativa.')
    const rows=await localDb.employees.toArray(),q=query.trim().toLocaleLowerCase()
    return rows.filter(e=>e.active&&(isProgramManager(actor)||e.profileId===actor.id)&&(!q||e.hmc?.includes(q)||e.name.toLocaleLowerCase().includes(q))).slice(0,50)
  }
  async importEmployees(rows: EmployeeLink[], actor: Profile) {
    if(!isProgramManager(actor))throw new Error('Somente gestores podem importar colaboradores.')
    const keys=new Set<string>(),people=new Map<string,string>()
    for(const row of rows){const key=`${row.hmc??row.id}|${row.squadId}`,identity=JSON.stringify([row.name,row.departmentCode]);if(!row.name.trim()||!row.squadId||!row.departmentCode||keys.has(key)||row.hmc&&people.has(row.hmc)&&people.get(row.hmc)!==identity)throw new Error('Colaborador inválido, duplicado ou com identificação conflitante.');keys.add(key);if(row.hmc)people.set(row.hmc,identity)}
    await localDb.transaction('rw',localDb.employees,async()=>{for(const row of rows){const linked=row.hmc?await localDb.employees.where('hmc').equals(row.hmc).first():undefined;await localDb.employees.put({...row,id:row.id,profileId:linked?.profileId})}})
  }
  async linkEmployee(hmc: string, profileId: string, actor: Profile) {
    if(!actor.active||actor.role!=='ADMIN')throw new Error('Somente ADMIN pode associar HMC ao login.')
    await localDb.transaction('rw',[localDb.employees,localDb.profiles],async()=>{
      if(!await localDb.profiles.get(profileId))throw new Error('Login não encontrado.')
      const conflicting=await localDb.employees.where('profileId').equals(profileId).filter(e=>e.hmc!==hmc).count();if(conflicting)throw new Error('Login já vinculado a outro HMC.')
      const rows=await localDb.employees.where('hmc').equals(hmc).toArray();if(!rows.length)throw new Error('HMC não encontrado.');await localDb.employees.bulkPut(rows.map(e=>({...e,profileId})))
    })
  }
  private async employee(employeeId: string, actor: Profile, snapshot?: PackageParticipant): Promise<EmployeeLink> {
    const participant=snapshot?participantSnapshot(snapshot):(await this.listParticipants()).find(p=>p.id===employeeId)
    if(participant){
      if(participant.id!==employeeId||!participant.name.trim()||!participant.department.trim()||!/^0[1-8]$/.test(participant.squadCode)||participant.squadId!==`squad-${Number(participant.squadCode)}`)throw new Error('Confirme nome, área e Squad do participante.')
      return {id:participant.id,hmc:participant.hmc,name:participant.name,departmentCode:participant.department,department:participant.department,squadId:participant.squadId,squadCode:participant.squadCode,active:true,sourceVersion:participant.sourceVersion,isScrumMaster:participant.isScrumMaster}
    }
    const employee=await localDb.employees.get(employeeId)
    return employee??{id:employeeId,hmc:employeeId.startsWith('manual:')?employeeId.slice(7)||null:null,name:actor.name,departmentCode:actor.department,department:actor.department,squadId:actor.squadId??'local',squadCode:'LOCAL',active:true,sourceVersion:'manual-local'}
  }
  private async authorizeIdea(id: string) {
    const idea=await localDb.ideas.get(id)
    if(!idea||idea.type!=='Package')throw new Error('Ideia Package não encontrada na base local.')
    return idea
  }
  async savePackageRevision(input: {data:PackageData;context:PackageContext;idempotencyKey:string}, actor: Profile) {
    requireStudioWriter(actor)
    validatePackageContext(input.context)
    const data=packageSchema.parse(input.data),employee=await this.employee(input.context.employeeId,{...actor,name:data.name},input.context.participant)
    if(!isProgramManager(actor)&&employee.squadId!==actor.squadId)throw new Error('Você pode alterar somente seu Squad.')
    if(data.hmc!==(employee.hmc??'')||data.name!==employee.name)throw new Error('Confirme a identificação selecionada antes de salvar a revisão.')
    if(input.context.ideaId){const idea=await this.authorizeIdea(input.context.ideaId);if(!isProgramManager(actor)&&idea.squadId!==actor.squadId)throw new Error('Você pode alterar somente seu Squad.')}
    const result=calculate(data)
    return localDb.transaction('rw',localDb.packageRevisions,async()=>{
      const prior=await localDb.packageRevisions.where('[userId+idempotencyKey]').equals([actor.id,input.idempotencyKey]).first();if(prior)return prior
      const revision:PackageRevision={id:randomUUID(),userId:actor.id,idempotencyKey:input.idempotencyKey,ideaId:input.context.ideaId,createdAt:new Date().toISOString(),data,context:input.context,result,beneficiary:employee,revision:await localDb.packageRevisions.where('userId').equals(actor.id).count()+1,templateVersion:packageManifest.version,calculationVersion:packageManifest.calculationVersion,classification:'technical-estimate'}
      await localDb.packageRevisions.add(revision);return revision
    })
  }
  async listPackageRevisions(ideaId: string|undefined, actor: Profile) {
    if(!actor.active)throw new Error('Sessão inativa.')
    if(ideaId){const idea=await localDb.ideas.get(ideaId);if(!idea||idea.type!=='Package')return []}
    return (ideaId?await localDb.packageRevisions.where('ideaId').equals(ideaId).toArray():await localDb.packageRevisions.where('userId').equals(actor.id).toArray()).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
  }
  async createStudioIdea(input: IdeaSubmission, actor: Profile) {
    requireStudioWriter(actor)
    const employee=await this.employee(input.employeeId,{...actor,name:input.draft.owner},input.participant)
    if(!isProgramManager(actor)&&employee.squadId!==actor.squadId)throw new Error('Você pode alterar somente seu Squad.')
    if(!await localDb.squads.get(employee.squadId))throw new Error('Squad não encontrado na base local. Confira o vínculo antes de criar a ideia.')
    if(!input.draft.title.trim()||!input.draft.description.trim()||input.draft.expectedSaving<0||!Number.isFinite(input.draft.expectedSaving))throw new Error('Preencha título, proposta e estimativa válida.')
    return localDb.transaction('rw',[localDb.ideas,localDb.dashboard,localDb.studioSubmissions,localDb.packageRevisions],async()=>{
      const key=`${actor.id}:${input.idempotencyKey}`,prior=await localDb.studioSubmissions.get(key)
      if(prior){const idea=await localDb.ideas.get(prior.ideaId);if(idea)return idea;throw new Error('Envio anterior sem ideia. Contate o administrador.')}
      const idea:Idea={...input.draft,id:randomUUID(),status:'Brainstorm (LI1)',owner:employee.name,creator:actor.name,squadId:employee.squadId,department:employee.department,approvedSaving:0,actualSaving:0,forecastSaving:0,comments:0,attachments:0,history:[]}
      await localDb.ideas.add(idea)
      if(input.package){
        const revision=await this.savePackageRevision({...input.package,context:{...input.package.context,ideaId:idea.id}},actor)
        idea.packageRevisionId=revision.id
        idea.expectedSaving=revision.result.annualSaving>=0?revision.result.annualSaving:0
        idea.expectedSavingKnown=revision.result.annualSaving>=0
        await localDb.ideas.put(idea)
      }
      await localDb.studioSubmissions.add({id:key,userId:actor.id,ideaId:idea.id})
      const cached=await localDb.dashboard.get('latest');if(cached)await localDb.dashboard.put({...cached,snapshot:{...cached.snapshot,ideas:[idea,...cached.snapshot.ideas]}})
      return idea
    })
  }
  async copyPackageSaving(revisionId: string, actor: Profile) {
    requireStudioWriter(actor)
    if(!actor.id)throw new Error('Sessão local indisponível.')
    const revision=await localDb.packageRevisions.get(revisionId)
    if(!revision?.ideaId||revision.result.annualSaving<0)throw new Error('Vincule a uma ideia e use uma estimativa não negativa.')
    const linked=await this.authorizeIdea(revision.ideaId)
    if(!isProgramManager(actor)&&linked.squadId!==actor.squadId)throw new Error('Você pode alterar somente seu Squad.')
    await localDb.transaction('rw',[localDb.ideas,localDb.dashboard],async()=>{
      const idea=await localDb.ideas.get(revision.ideaId!);if(!idea)throw new Error('Ideia não encontrada.')
      const updated={...idea,expectedSaving:revision.result.annualSaving,expectedSavingKnown:true,packageRevisionId:revision.id}
      await localDb.ideas.put(updated);const cached=await localDb.dashboard.get('latest');if(cached)await localDb.dashboard.put({...cached,snapshot:{...cached.snapshot,ideas:cached.snapshot.ideas.map(i=>i.id===idea.id?updated:i)}})
    })
  }
  async generatePackageExport(revisionId: string, actor: Profile) {
    const revision=await localDb.packageRevisions.get(revisionId)
    if(!revision)throw new Error('Revisão não encontrada.')
    if(revision.userId!==actor.id){if(!revision.ideaId)throw new Error('Revisão privada.');await this.authorizeIdea(revision.ideaId)}
    const id=revision.id,prior=await localDb.packageExports.get(id),file=await localDb.packageFiles.get(id)
    if(prior?.status==='completed'&&file)return {record:prior,blob:file.blob}
    const pending:PackageExport={id,revisionId,userId:revision.userId,status:'generating',fileName:'',createdAt:new Date().toISOString()};await localDb.packageExports.put(pending)
    try {
      const output=await exportPackageInWorker(revision),hash=await sha256Bytes(new Uint8Array(await output.blob.arrayBuffer())),record:PackageExport={...pending,status:'completed',fileName:output.filename,hash}
      await localDb.transaction('rw',[localDb.packageFiles,localDb.packageExports],async()=>{await localDb.packageFiles.put({id,blob:output.blob});await localDb.packageExports.put(record)})
      return {record,blob:output.blob}
    }catch(reason){await localDb.packageExports.put({...pending,status:'failed',error:reason instanceof Error?reason.message:'Falha na geração.'});throw reason}
  }
}
