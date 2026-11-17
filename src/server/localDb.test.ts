import { MOCK_USERS } from '../mocks/authMocks'
// @vitest-environment node
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LocalDatabase } from './localDb'
import seed from '../mocks/seedData.json'
import type { AppSnapshot, Idea } from '../types/domain'

let dir:string,db:LocalDatabase
const seedFile=join(process.cwd(),'src/mocks/seedData.json')
const draft=(title='Ideia LAN')=>({...seed.ideas[0],id:undefined,mbiId:undefined,title,squadId:'squad-1',status:'Brainstorm (LI1)',approvedSaving:0,actualSaving:0,forecastSaving:0})
beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),'crp-lan-test-'));db=new LocalDatabase(join(dir,'local-db.json'),seedFile)})
afterEach(async()=>{await rm(dir,{recursive:true,force:true})})
describe('banco compartilhado no host',()=>{
  it('entrega alertas do Squad certo e persiste a leitura por usuário',async()=>{
    const idea=await db.rpc(MOCK_USERS.SQUAD_MEMBER,'createIdea',[draft()]) as Idea
    await db.rpc(MOCK_USERS.SQUAD_MEMBER,'updateIdea',[idea.id,{status:'Registrada (LI2)'}])
    const member=await db.rpc(MOCK_USERS.SQUAD_MEMBER,'getSnapshot',[]) as AppSnapshot
    const admin=await db.rpc(MOCK_USERS.ADMIN,'getSnapshot',[]) as AppSnapshot
    const alert=member.notifications.find(item=>item.href===`/ideas/${idea.id}`)
    expect(alert).toMatchObject({squadId:'squad-1',read:false})
    expect(admin.notifications.some(item=>item.id===alert!.id)).toBe(true)
    expect((await db.rpc(MOCK_USERS.MANAGER,'getSnapshot',[]) as AppSnapshot).notifications.some(item=>item.id===alert!.id)).toBe(true)
    await db.rpc({...MOCK_USERS.SQUAD_MEMBER,id:'other-member',squadId:'squad-2'},'notifications.markRead',[[alert!.id]])
    await db.rpc(MOCK_USERS.SQUAD_MEMBER,'notifications.markRead',[[alert!.id]])
    const restarted=new LocalDatabase(join(dir,'local-db.json'),seedFile)
    expect((await restarted.rpc(MOCK_USERS.SQUAD_MEMBER,'getSnapshot',[]) as AppSnapshot).notifications.find(item=>item.id===alert!.id)?.read).toBe(true)
    expect((await restarted.rpc(MOCK_USERS.ADMIN,'getSnapshot',[]) as AppSnapshot).notifications.find(item=>item.id===alert!.id)?.read).toBe(false)
  })
  it('gera avisos de reunião e de ação próxima do prazo sem duplicar lembretes',async()=>{
    const meeting={...seed.meetings[0],id:'meeting-notification',squadId:'squad-1'}
    await db.mutate(MOCK_USERS.SQUAD_MEMBER,'POST',{collection:'meetings',record:meeting})
    const due=new Date();due.setDate(due.getDate()+1)
    const dueDate=[due.getFullYear(),String(due.getMonth()+1).padStart(2,'0'),String(due.getDate()).padStart(2,'0')].join('-')
    const action={...seed.actions[0],id:'action-notification',squadId:'squad-1',dueDate,status:'Open'}
    await db.mutate(MOCK_USERS.SQUAD_MEMBER,'POST',{collection:'actions',record:action})
    await db.refreshActionReminders()
    await db.refreshActionReminders()
    const member=await db.rpc(MOCK_USERS.SQUAD_MEMBER,'getSnapshot',[]) as AppSnapshot
    expect(member.notifications.some(item=>item.href==='/meetings/meeting-notification')).toBe(true)
    expect(member.notifications.filter(item=>item.id===`action-due:${action.id}:${dueDate}`)).toHaveLength(1)
    expect(member.notifications.some(item=>item.href==='/actions')).toBe(true)
    expect((await db.rpc({...MOCK_USERS.SQUAD_MEMBER,id:'other-member',squadId:'squad-2'},'getSnapshot',[]) as AppSnapshot).notifications).toHaveLength(0)
  })
  it('serializa criacoes concorrentes e preserva dados apos reiniciar',async()=>{
    await Promise.all(Array.from({length:20},(_,i)=>db.rpc(MOCK_USERS.SQUAD_MEMBER,'createIdea',[draft(`Concorrente ${i}`)])))
    const restarted=new LocalDatabase(join(dir,'local-db.json'),seedFile)
    const snapshot=await restarted.rpc(MOCK_USERS.MANAGER,'getSnapshot',[]) as AppSnapshot
    expect(snapshot.ideas).toHaveLength(seed.ideas.length+20)
    expect(new Set(snapshot.ideas.map(i=>i.id)).size).toBe(snapshot.ideas.length)
    expect(JSON.parse(await readFile(join(dir,'local-db.json'),'utf8')).revision).toBe(20)
  })
  it('nega escrita ao Viewer e limita membros ao proprio Squad',async()=>{
    await expect(db.rpc(MOCK_USERS.MANAGER,'createIdea',[draft()])).rejects.toThrow('permissao')
    await expect(db.rpc(MOCK_USERS.SQUAD_MEMBER,'createIdea',[{...draft(),squadId:'squad-2'}])).rejects.toThrow('Squad')
    await expect(db.rpc(MOCK_USERS.SQUAD_MEMBER,'createIdea',[{...draft(),status:'Aprovadas (LI4)'}])).rejects.toThrow('gestor')
  })
  it('registra aprovacao, impede adulterar historico e restaura o seed somente como ADMIN',async()=>{
    const idea=await db.rpc(MOCK_USERS.SQUAD_MEMBER,'createIdea',[draft()]) as Idea
    await expect(db.rpc(MOCK_USERS.SQUAD_MEMBER,'updateIdea',[idea.id,{status:'Aprovadas (LI4)'}])).rejects.toThrow('permissao')
    const updated=await db.rpc(MOCK_USERS.ADMIN,'updateIdea',[idea.id,{status:'Aprovadas (LI4)',history:[]}]) as Idea
    expect(updated.history).toHaveLength(2)
    expect(updated.history[1].author).toBe('Ana Administradora')
    expect(()=>db.reset(MOCK_USERS.MANAGER)).toThrow('permissao')
    await db.reset(MOCK_USERS.ADMIN)
    expect((await db.rpc(MOCK_USERS.MANAGER,'getSnapshot',[]) as AppSnapshot).ideas).toHaveLength(seed.ideas.length)
  })
  it('nao confirma transacoes invalidas e avisa assinantes so apos persistir',async()=>{
    const revisions:number[]=[]
    const unsubscribe=db.subscribe(rev=>revisions.push(rev))
    await expect(db.rpc(MOCK_USERS.ADMIN,'createIdea',[{...draft(),expectedSaving:-1}])).rejects.toThrow()
    expect(revisions).toEqual([])
    await db.rpc(MOCK_USERS.ADMIN,'createIdea',[draft()])
    expect(revisions).toEqual([1]);unsubscribe()
    const stored=JSON.parse(await readFile(join(dir,'local-db.json'),'utf8'))
    expect(stored.snapshot.ideas).toHaveLength(seed.ideas.length+1)
  })
  it('preserva revisao MCE contra edicoes concorrentes',async()=>{
    const request={month:'2026-11-01',entries:[],close:false,expectedRevision:0}
    await db.rpc(MOCK_USERS.ADMIN,'mce.saveMonth',[request])
    await expect(db.rpc(MOCK_USERS.ADMIN,'mce.saveMonth',[request])).rejects.toThrow('outro usuario')
    expect((await db.rpc(MOCK_USERS.MANAGER,'mce.load',[]) as {closures:{revision:number}[]}).closures[0].revision).toBe(1)
  })
})

describe('gerenciamento de usuários e RBAC',()=>{
  const user={name:'João da Silva',username:'joao.silva',email:'',department:'PC',role:'SQUAD_MEMBER',programFunction:'Scrum Master',squadId:'squad-2',active:true}
  it('persiste o cadastro, separa função e role, e audita alterações',async()=>{
    const saved=await db.rpc(MOCK_USERS.ADMIN,'users.save',[user]) as import('../types/domain').Profile
    expect(saved.role).toBe('SQUAD_MEMBER');expect(saved.programFunction).toBe('Scrum Master')
    await db.rpc(MOCK_USERS.ADMIN,'users.save',[{...user,id:saved.id,active:false}])
    const restarted=new LocalDatabase(join(dir,'local-db.json'),seedFile)
    const snapshot=await restarted.rpc(MOCK_USERS.ADMIN,'getSnapshot',[]) as AppSnapshot
    expect(snapshot.profiles.find(p=>p.id===saved.id)?.active).toBe(false)
    const audit=await restarted.rpc(MOCK_USERS.ADMIN,'users.audit',[saved.id]) as {before:{active:boolean}|null;after:{active:boolean}}[]
    expect(audit).toHaveLength(2);expect(audit[0].before?.active).toBe(true);expect(audit[0].after.active).toBe(false)
  })
  it('nega gerenciamento a participantes e gerência, inclusive pelo endpoint genérico',async()=>{
    for(const role of ['MANAGER','SQUAD_MEMBER'] as const){
      await expect(db.rpc(MOCK_USERS[role],'users.save',[user])).rejects.toThrow('permissao')
      await expect(db.rpc(MOCK_USERS[role],'users.audit',[])).rejects.toThrow('permissao')
      expect(()=>db.mutate(MOCK_USERS[role],'POST',{collection:'profiles',record:user})).toThrow()
    }
  })
  it('valida unicidade, vínculo ao Squad e preserva o ADMIN da sessão',async()=>{
    await db.rpc(MOCK_USERS.ADMIN,'users.save',[user])
    await expect(db.rpc(MOCK_USERS.ADMIN,'users.save',[{...user,username:'JOAO.SILVA'}])).rejects.toThrow('já cadastrado')
    await expect(db.rpc(MOCK_USERS.ADMIN,'users.save',[{...user,username:'outro',squadId:''}])).rejects.toThrow('Squad válido')
    await expect(db.rpc(MOCK_USERS.ADMIN,'users.save',[{...user,id:'10000000-0000-4000-8000-000000000001',username:'admin',active:false,role:'ADMIN',programFunction:'Key Person'}])).rejects.toThrow('próprio acesso')
  })
  it('filtra leituras no servidor e mantém gerência com visão global sem escrita',async()=>{
    const member=await db.rpc(MOCK_USERS.SQUAD_MEMBER,'getSnapshot',[]) as AppSnapshot
    expect(member.ideas.length).toBeGreaterThan(0)
    expect(member.ideas.every(i=>i.squadId==='squad-1')).toBe(true)
    expect(member.squads.map(s=>s.id)).toEqual(['squad-1'])
    expect(member.meetings.every(m=>m.squadId==='squad-1')).toBe(true)
    expect(member.monthlySavings.reduce((sum,m)=>sum+m.target,0)).toBeCloseTo(member.squads[0].target)
    const manager=await db.rpc(MOCK_USERS.MANAGER,'getSnapshot',[]) as AppSnapshot
    expect(manager.squads).toHaveLength(8)
    await expect(db.mutate(MOCK_USERS.MANAGER,'PUT',{collection:'actions',id:manager.actions[0].id,changes:{status:'Completed'}})).rejects.toThrow('permissao')
    const other=manager.ideas.find(i=>i.squadId!=='squad-1')!
    await expect(db.rpc(MOCK_USERS.SQUAD_MEMBER,'getIdeaEvidence',[other.id])).rejects.toThrow('Squad')
    await expect(db.rpc(MOCK_USERS.SQUAD_MEMBER,'downloadGeneratedReport',[{id:'any-report'}])).rejects.toThrow('permissao')
    const people=await db.rpc(MOCK_USERS.SQUAD_MEMBER,'studio.listParticipants',[]) as {squadId:string}[]
    expect(people.every(p=>p.squadId==='squad-1')).toBe(true)
  })
})
