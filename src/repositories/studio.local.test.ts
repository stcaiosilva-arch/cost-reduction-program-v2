// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { localDb } from '../lib/database/localDb'
import { LocalStudioRepository } from './studio.local'
import { findPackageParticipant } from '../lib/package/participants'
import { demoDraft, draftToData } from '../lib/package/draft'
import { saveStudioDraft, loadStudioDraft } from '../lib/package/drafts'
import { mockSnapshot } from '../mocks/data'
import { applyParticipantSquads } from './participants.local'
import type { IdeaDraft, Profile } from '../types/domain'
import type { PackageContext, PackageDraft } from '../types/studio'

const actor:Profile={id:'test-local-user',name:'Sessão local',email:'',role:'ADMIN',active:true,department:'Session department',squadId:'squad-1'}
beforeEach(async()=>{await Promise.all([localDb.packageRevisions.clear(),localDb.studioDrafts.clear(),localDb.studioSubmissions.clear(),localDb.studioParticipants.clear(),localDb.participantMembershipChanges.clear(),localDb.ideas.clear(),localDb.dashboard.clear(),localDb.squads.clear()]);await localDb.squads.bulkPut(structuredClone(mockSnapshot.squads))})
describe('local participant snapshots',()=>{
  it('nega alterações e cópia de saving à Gerência',async()=>{
    const repo=new LocalStudioRepository(),manager={...actor,role:'MANAGER' as const}
    await expect(repo.copyPackageSaving('any',manager)).rejects.toThrow('não pode alterar')
    await expect(repo.createStudioIdea({} as import('../types/studio').IdeaSubmission,manager)).rejects.toThrow('não pode alterar')
    await expect(repo.savePackageRevision({} as Parameters<typeof repo.savePackageRevision>[0],manager)).rejects.toThrow('não pode alterar')
  })
  it.each([60,45,30])('registers a linked immutable revision without downloading Excel (%s proposed pieces)',async(proposed)=>{
    const repo=new LocalStudioRepository(),participant=findPackageParticipant('package-person-030')!,values=demoDraft()
    values.name=participant.name;values.hmc='';values.proposal.partsPerBox=String(proposed)
    values.actual.photo=values.proposal.photo='data:image/jpeg;base64,/9j/2Q=='
    values.reviewConfirmed=true
    const context:PackageContext={year:2026,title:'Snapshot [PACKAGE IMPROVMENT]',employeeId:participant.id,participant,demandSource:'manual',demandJustification:'',costsSource:'',costsDate:'',premisesVersion:'logistics-2026-10-v1',changes:{case:'no',middle:'no'}}
    const draft:IdeaDraft={title:context.title,description:'Current and proposed scenarios',category:'Embalagem',type:'Package',status:'Brainstorm (LI1)',squadId:'squad-6',department:participant.department,owner:participant.name,creator:participant.name,expectedSaving:0,approvedSaving:0,forecastSaving:0,actualSaving:0,createdAt:'2026-10-15',plannedImplementation:'',validation:'Pendente',priority:'Média',risk:'Médio',tags:[]}
    const input={draft,employeeId:participant.id,participant,idempotencyKey:'register',package:{data:draftToData(values),context,idempotencyKey:'register-revision'}}
    const idea=await repo.createStudioIdea(input,actor),revision=(await repo.listPackageRevisions(idea.id,actor))[0]
    expect(idea.packageRevisionId).toBe(revision.id)
    expect(revision.context.ideaId).toBe(idea.id)
    expect(idea.expectedSaving).toBe(proposed>=45?revision.result.annualSaving:0)
    expect(idea.expectedSavingKnown).toBe(proposed>=45)
    expect([idea.approvedSaving,idea.forecastSaving,idea.actualSaving]).toEqual([0,0,0])
    expect(await localDb.packageExports.count()).toBe(0)
    expect((await repo.createStudioIdea(input,actor)).id).toBe(idea.id)
    expect(await localDb.packageRevisions.count()).toBe(1)
    const historical=structuredClone(revision.data)
    values.actual.length='999';context.title='Changed'
    expect((await repo.listPackageRevisions(idea.id,actor))[0].data).toEqual(historical)
  })
  it('rolls back idea creation when the revision is invalid',async()=>{
    const repo=new LocalStudioRepository(),participant=findPackageParticipant('package-person-030')!,values=demoDraft()
    const context:PackageContext={year:2026,title:'Invalid',employeeId:participant.id,participant,demandSource:'manual',demandJustification:'',costsSource:'',costsDate:''}
    const draft:IdeaDraft={title:'Invalid',description:'Invalid revision',category:'Embalagem',type:'Package',status:'Brainstorm (LI1)',squadId:'squad-6',department:participant.department,owner:participant.name,creator:participant.name,expectedSaving:0,approvedSaving:0,forecastSaving:0,actualSaving:0,createdAt:'2026-10-15',plannedImplementation:'',validation:'Pendente',priority:'Média',risk:'Médio',tags:[]}
    await expect(repo.createStudioIdea({draft,employeeId:participant.id,participant,idempotencyKey:'invalid',package:{data:draftToData(values),context,idempotencyKey:'invalid-revision'}},actor)).rejects.toThrow()
    expect(await localDb.ideas.count()).toBe(0)
    expect(await localDb.packageRevisions.count()).toBe(0)
  })
  it('uses the chosen squad/department, allows missing HMC and prevents duplicate submissions',async()=>{
    const participant=findPackageParticipant('package-person-030')!,repo=new LocalStudioRepository()
    const draft:IdeaDraft={title:'Package example',description:'Current and proposed scenarios',category:'Embalagem',type:'Package',status:'Brainstorm (LI1)',squadId:'squad-1',department:'Wrong fallback',owner:participant.name,creator:'Local',expectedSaving:0,expectedSavingKnown:false,approvedSaving:0,forecastSaving:0,actualSaving:0,createdAt:'2026-10-15',plannedImplementation:'',validation:'Pendente',priority:'Média',risk:'Médio',tags:[]}
    const input={draft,employeeId:participant.id,participant,idempotencyKey:'same-submission'}
    const first=await repo.createStudioIdea(input,actor),retry=await repo.createStudioIdea(input,actor)
    expect(first).toMatchObject({squadId:'squad-6',department:'Materiais KD',owner:'Henrique Zandoná Berto',status:'Brainstorm (LI1)'})
    expect(retry.id).toBe(first.id);expect(await localDb.ideas.count()).toBe(1)
  })
  it('persists pending HMC and participant snapshots in immutable/idempotent revisions',async()=>{
    const participant=findPackageParticipant('package-person-039')!,repo=new LocalStudioRepository(),draft=demoDraft()
    draft.name=participant.name;draft.hmc='';draft.actual.photo=draft.proposal.photo='data:image/jpeg;base64,/9j/2Q==';draft.costsConfirmed=draft.reviewConfirmed=true
    const context:PackageContext={year:2026,demandSource:'manual',demandJustification:'1600 peças por ano',costsSource:'Exemplo',costsDate:'2026-10-15',title:'Example',employeeId:participant.id,participant}
    const input={data:draftToData(draft),context,idempotencyKey:'immutable'}
    const first=await repo.savePackageRevision(input,actor);context.participant!.name='Changed after save'
    const saved=(await repo.listPackageRevisions(undefined,actor))[0]
    expect(saved.context.participant?.name).toBe('Thais Rosana Lopes');expect(saved.beneficiary).toMatchObject({hmc:null,squadId:'squad-8',department:'Materiais KD'})
    context.participant=findPackageParticipant(participant.id)
    expect((await repo.savePackageRevision(input,actor)).id).toBe(first.id)
  })
  it('restores participant selection, preserves a historical snapshot and isolates users',async()=>{
    const participant=findPackageParticipant('package-person-040')!,draft:PackageDraft={id:'new',userId:actor.id,flow:'package',schemaVersion:1,step:0,values:demoDraft(),photos:{},context:{year:2026,title:'',demandSource:'manual',demandJustification:'',costsSource:'',costsDate:'2026-10-15',employeeId:participant.id,participant},updatedAt:'',expiresAt:''}
    await saveStudioDraft(draft)
    expect((await loadStudioDraft(actor.id,'new'))?.context.participant).toEqual(participant)
    expect(await loadStudioDraft('another-user','new')).toBeUndefined()
  })
  it('updates membership once, persists changes in lookup, and leaves earlier snapshots/financial results alone',async()=>{
    const repo=new LocalStudioRepository(),before=await repo.listParticipants(),thais=before.find(p=>p.name==='Thais Rosana Lopes')!
    const draft=demoDraft();draft.name=thais.name;draft.hmc='';draft.actual.photo=draft.proposal.photo='data:image/jpeg;base64,/9j/2Q==';draft.costsConfirmed=draft.reviewConfirmed=true
    const context:PackageContext={year:2026,demandSource:'manual',demandJustification:'1600 peças por ano',costsSource:'Exemplo',costsDate:'2026-10-15',title:'Example',employeeId:thais.id,participant:thais}
    await repo.savePackageRevision({data:draftToData(draft),context,idempotencyKey:'before-transfer'},actor)
    await repo.updateParticipantSquad(thais.id,'06');await repo.updateParticipantSquad(thais.id,'06')
    expect((await new LocalStudioRepository().searchParticipants('Thais'))[0]).toMatchObject({id:thais.id,squadId:'squad-6',squadCode:'06',hmc:null})
    expect((await repo.listPackageRevisions(undefined,actor))[0].beneficiary.squadId).toBe('squad-8')
    expect(await localDb.participantMembershipChanges.count()).toBe(1)
    const updated=applyParticipantSquads(mockSnapshot.squads,await repo.listParticipants())
    expect(updated.find(s=>s.id==='squad-6')?.members.map(m=>m.name)).toContain(thais.name)
    expect(updated.find(s=>s.id==='squad-8')?.members.map(m=>m.name)).not.toContain(thais.name)
    expect(updated.map(s=>[s.target,s.saving,s.ideasCount])).toEqual(mockSnapshot.squads.map(s=>[s.target,s.saving,s.ideasCount]))
    await expect(repo.updateParticipantSquad(thais.id,'99')).rejects.toThrow()
    expect(await localDb.participantMembershipChanges.count()).toBe(1)
  })
})
