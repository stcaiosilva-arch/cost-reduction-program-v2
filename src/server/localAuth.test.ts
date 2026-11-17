// @vitest-environment node
import { mkdtemp, mkdir, copyFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LocalDatabase, localDbPlugin } from './localDb'
import { hashPassword, LocalAuth } from './localAuth'
import type { IncomingMessage } from 'node:http'
import type { AppSnapshot, Profile } from '../types/domain'

let dir:string,server:ViteDevServer,base:string,adminCookie:string
const password='Apenas-teste-aleatorio-2026!'
const admin:Profile={id:'auth-admin',username:'auth.admin',name:'Admin Real',email:'',department:'PC',role:'ADMIN',active:true,programFunction:'Key Person'}
const manager:Profile={...admin,id:'auth-manager',username:'auth.manager',name:'Gestor Real',role:'MANAGER',programFunction:'Gerência'}
const member:Profile={...admin,id:'auth-member',username:'auth.member',name:'Membro Real',role:'SQUAD_MEMBER',squadId:'squad-2',programFunction:'Scrum Master'}
const disabled:Profile={...manager,id:'auth-disabled',username:'auth.disabled',active:false}
async function request(path='',cookie='',payload?:unknown,headers:Record<string,string>={}){
  return fetch(base+'/api/local-db'+path,{method:payload===undefined?'GET':'POST',headers:{...headers,...(cookie?{Cookie:cookie}:{}),'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload)})
}
async function login(username:string){const response=await request('/auth/login','',{username,password});expect(response.status).toBe(200);return response.headers.get('set-cookie')!.split(';')[0]}
beforeAll(async()=>{
  dir=await mkdtemp(join(tmpdir(),'crp-auth-'))
  await mkdir(join(dir,'src/mocks'),{recursive:true})
  await copyFile(join(process.cwd(),'src/mocks/seedData.json'),join(dir,'src/mocks/seedData.json'))
  const db=new LocalDatabase(join(dir,'src/mocks/local-db.json'),join(dir,'src/mocks/seedData.json'))
  const hash=await hashPassword(password)
  await db.run(true,d=>{d.snapshot.profiles=[admin,manager,member,disabled];d.auth={credentials:Object.fromEntries([admin,manager,member,disabled].map(p=>[p.id,hash])),sessions:{}}})
  server=await createServer({root:dir,configFile:false,plugins:[localDbPlugin(dir,true)],server:{host:'127.0.0.1',port:0},logLevel:'silent'})
  await server.listen();const address=server.httpServer!.address() as {port:number};base=`http://127.0.0.1:${address.port}`
  adminCookie=await login(admin.username!)
},20000)
afterAll(async()=>{await server?.close();await rm(dir,{recursive:true,force:true})})
describe('autenticação LAN real e RBAC pelo HTTP',()=>{
  it('mantém o usuário e o participante do squad vinculados ao editar função, nome e status',async()=>{
    const input={name:'Arthur Locatelli',username:'arthur.locatelli',email:'',department:'Logística',role:'SQUAD_MEMBER',programFunction:'Squad Member',squadId:'squad-1',active:true}
    const created=await request('/rpc',adminCookie,{method:'users.save',args:[input]})
    expect(created.status).toBe(200)
    const profile=await created.json() as Profile
    let snapshot=await (await request('',adminCookie)).json() as AppSnapshot
    expect(snapshot.squads.find(s=>s.id==='squad-1')?.members.find(m=>m.profileId===profile.id)).toMatchObject({name:'Arthur Locatelli',role:'Participante',active:true})
    expect((await request('/rpc',adminCookie,{method:'users.save',args:[{...profile,name:'Arthur Atualizado',programFunction:'Scrum Master',squadId:'squad-2'}]})).status).toBe(200)
    snapshot=await (await request('',adminCookie)).json() as AppSnapshot
    expect(snapshot.squads.find(s=>s.id==='squad-1')?.members.some(m=>m.profileId===profile.id)).toBe(false)
    expect(snapshot.squads.find(s=>s.id==='squad-2')?.members.find(m=>m.profileId===profile.id)).toMatchObject({name:'Arthur Atualizado',role:'Scrum Master',active:true})
    expect((await request('/rpc',adminCookie,{method:'users.save',args:[{...profile,name:'Arthur Atualizado',programFunction:'Scrum Master',squadId:'squad-2',active:false}]})).status).toBe(200)
    snapshot=await (await request('',adminCookie)).json() as AppSnapshot
    expect(snapshot.squads.find(s=>s.id==='squad-2')?.members.find(m=>m.profileId===profile.id)?.active).toBe(false)
    expect(snapshot.squads.find(s=>s.id==='squad-2')?.leader).not.toContain('Arthur Atualizado')
  })
  it('ADMIN cadastra e edita HMC, perfil, Squad e status com persistência e auditoria',async()=>{
    const input={name:'Participante de teste',username:'37999991',email:'',department:'Materials',role:'SQUAD_MEMBER',programFunction:'Scrum Master',squadId:'squad-1',active:true}
    const created=await request('/rpc',adminCookie,{method:'users.save',args:[input]})
    expect(created.status).toBe(200)
    const profile=await created.json() as Profile
    const changes={...profile,name:'Gestor de teste',role:'MANAGER',programFunction:'Gerência',squadId:'',active:false}
    const updated=await request('/rpc',adminCookie,{method:'users.save',args:[changes]})
    expect(updated.status).toBe(200)
    expect(await updated.json()).toMatchObject({id:profile.id,name:'Gestor de teste',username:'37999991',role:'MANAGER',active:false})
    const stored=JSON.parse(await readFile(join(dir,'src/mocks/local-db.json'),'utf8'))
    expect(stored.snapshot.profiles.find((p:Profile)=>p.id===profile.id)).toMatchObject({role:'MANAGER',active:false})
    const audit=await (await request('/rpc',adminCookie,{method:'users.audit',args:[profile.id]})).json()
    expect(audit.map((entry:{action:string})=>entry.action)).toEqual(['updated','created'])
    expect((await request('/rpc',adminCookie,{method:'users.save',args:[input]})).status).toBe(400)
    expect((await request('/rpc',adminCookie,{method:'users.save',args:[{...admin,active:false}]})).status).toBe(400)
  })
  it('aceita senha de sete caracteres e preserva os limites de tamanho',async()=>{
    expect(await hashPassword('Abc.123')).toMatch(/^scrypt\$/)
    await expect(hashPassword('Abc.12')).rejects.toThrow('entre 7 e 256')
    await expect(hashPassword('a'.repeat(257))).rejects.toThrow('entre 7 e 256')
  })
  it('nega APIs, eventos e arquivos sem cookie, mesmo com papel forjado',async()=>{
    for(const path of ['', '/events','/files/inexistente?role=ADMIN'])expect((await request(path,'',undefined,{'X-Sandbox-Role':'ADMIN'})).status).toBe(401)
    expect((await request('/rpc','',{method:'users.audit',args:[]})).status).toBe(401)
  })
  it('não expõe o JSON por URL direta ou pelo caminho absoluto do Vite',async()=>{
    for(const path of ['/src/mocks/local-db.json',`/@fs/${dir.replaceAll('\\','/')}/src/mocks/local-db.json`,'/src/mocks/seedData.json'])expect((await fetch(base+path)).status).toBe(403)
  })
  it('emite cookie HttpOnly persistente e retorna somente perfil e snapshot autorizados',async()=>{
    const response=await request('/auth/login','',{username:admin.username,password})
    const cookie=response.headers.get('set-cookie')!
    expect(cookie).toContain('HttpOnly');expect(cookie).toContain('SameSite=Strict');expect(cookie).toContain('Max-Age=28800')
    expect(await response.json()).toEqual(admin)
    const snapshot=await (await request('',adminCookie)).json()
    expect(snapshot.profiles).toContainEqual(admin)
    expect(JSON.stringify(snapshot)).not.toContain('scrypt$')
  })
  it('restaura sessão e a mantém após recriar o serviço no host',async()=>{
    expect(await (await request('/auth/session',adminCookie)).json()).toEqual(admin)
    const restarted=new LocalAuth(new LocalDatabase(join(dir,'src/mocks/local-db.json'),join(dir,'src/mocks/seedData.json')))
    expect(await restarted.authenticate({headers:{cookie:adminCookie}} as IncomingMessage)).toEqual(admin)
    const stored=await readFile(join(dir,'src/mocks/local-db.json'),'utf8')
    expect(stored).not.toContain(password);expect(stored).not.toContain(adminCookie.split('=')[1])
  })
  it('gerência tem visão global e não recebe privilégios administrativos',async()=>{
    const cookie=await login(manager.username!)
    const snapshot=await (await request('',cookie,undefined,{'X-Sandbox-Role':'ADMIN'})).json() as AppSnapshot
    expect(snapshot.squads).toHaveLength(8);expect(snapshot.profiles).toEqual([manager])
    for(const method of ['users.audit','users.save','getResetPreview','studio.importEmployees'])expect((await request('/rpc',cookie,{method,args:[]})).status).toBe(403)
  })
  it('usa o Squad do usuário real, incluindo Scrum Master, em todas as leituras',async()=>{
    const cookie=await login(member.username!)
    const snapshot=await (await request('',cookie)).json() as AppSnapshot
    expect(snapshot.squads.map(s=>s.id)).toEqual(['squad-2'])
    expect(snapshot.ideas.every(i=>i.squadId==='squad-2')).toBe(true)
    const global=await (await request('',adminCookie)).json() as AppSnapshot
    const other=global.ideas.find(i=>i.squadId==='squad-1')!
    expect((await request('/rpc',cookie,{method:'getIdeaEvidence',args:[other.id]})).status).toBe(403)
    expect((await request('/rpc',cookie,{method:'users.audit',args:[]})).status).toBe(403)
  })
  it('logout invalida a sessão no servidor e limpa o cookie',async()=>{
    const cookie=await login(manager.username!)
    const response=await request('/auth/logout',cookie,{})
    expect(response.status).toBe(200);expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
    expect((await request('',cookie)).status).toBe(401)
    expect(await (await request('/auth/session',cookie)).json()).toBeNull()
  })
  it('desativação do perfil revoga o acesso de uma sessão existente',async()=>{
    const cookie=await login(member.username!)
    const response=await request('/rpc',adminCookie,{method:'users.save',args:[{...member,active:false}]})
    expect(response.status).toBe(200);expect((await request('',cookie)).status).toBe(401)
  })
  it('permite editar somente o próprio perfil nos três papéis, com persistência e validação',async()=>{
    for(const person of [admin,manager]){
      const cookie=await login(person.username!)
      const input={name:person.name+' Atualizado',email:person.username+'@example.com',department:'Nova área'}
      expect((await request('/auth/profile',cookie,{...input,id:member.id,role:'ADMIN'})).status).toBe(400)
      expect((await request('/auth/profile',cookie,{...input,name:' '})).status).toBe(400)
      const response=await request('/auth/profile',cookie,input)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({...person,...input})
      const restarted=new LocalAuth(new LocalDatabase(join(dir,'src/mocks/local-db.json'),join(dir,'src/mocks/seedData.json')))
      expect(await restarted.authenticate({headers:{cookie}} as IncomingMessage)).toEqual({...person,...input})
      await request('/auth/profile',cookie,{name:person.name,email:person.email,department:person.department})
    }
    // Re-enable the member deactivated by the preceding access-revocation test.
    await request('/rpc',adminCookie,{method:'users.save',args:[member]})
    const cookie=await login(member.username!)
    const response=await request('/auth/profile',cookie,{name:'Membro Atualizado',email:'member@example.com',department:'PC'})
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({id:member.id,name:'Membro Atualizado',role:'SQUAD_MEMBER',squadId:member.squadId})
    expect((await request('/auth/profile','',{name:'Intruso',email:'',department:''})).status).toBe(401)
  })
  it('troca a senha com confirmação da atual, preserva a sessão e revoga outras sessões',async()=>{
    const cookie=await login(manager.username!),other=await login(manager.username!)
    const nextPassword='Nova-senha-teste-2026!'
    expect((await request('/auth/password',cookie,{currentPassword:'incorreta',newPassword:nextPassword})).status).toBe(400)
    expect((await request('/auth/password',cookie,{currentPassword:password,newPassword:'curta'})).status).toBe(400)
    expect((await request('/auth/password',cookie,{currentPassword:password,newPassword:password})).status).toBe(400)
    expect((await request('/auth/password',cookie,{currentPassword:password,newPassword:nextPassword})).status).toBe(200)
    expect(await (await request('/auth/session',cookie)).json()).toEqual(manager)
    expect(await (await request('/auth/session',other)).json()).toBeNull()
    expect((await request('/auth/login','',{username:manager.username,password})).status).toBe(401)
    expect((await request('/auth/login','',{username:manager.username,password:nextPassword})).status).toBe(200)
    const stored=await readFile(join(dir,'src/mocks/local-db.json'),'utf8')
    expect(stored).not.toContain(nextPassword)
    const restarted=new LocalAuth(new LocalDatabase(join(dir,'src/mocks/local-db.json'),join(dir,'src/mocks/seedData.json')))
    expect(await restarted.authenticate({headers:{cookie}} as IncomingMessage)).toEqual(manager)
  })
  it('não revela se o usuário existe e limita tentativas repetidas',async()=>{
    const unknown=await request('/auth/login','',{username:'inexistente',password})
    const inactive=await request('/auth/login','',{username:disabled.username,password})
    const wrong=await request('/auth/login','',{username:manager.username,password:'senha-incorreta'})
    expect(unknown.status).toBe(401);expect(inactive.status).toBe(401);expect(wrong.status).toBe(401)
    expect(await unknown.json()).toEqual(await inactive.json());expect(await wrong.json()).toEqual({error:'Usuário ou senha inválidos.'})
    for(let i=0;i<4;i++)expect((await request('/auth/login','',{username:'inexistente',password})).status).toBe(401)
    expect((await request('/auth/login','',{username:'inexistente',password})).status).toBe(429)
  })
  it('recusa requisições de outra origem e entradas malformadas',async()=>{
    expect((await request('/auth/logout',adminCookie,{}, {Origin:'https://outro.example'})).status).toBe(403)
    expect((await request('/auth/login','',{})).status).toBe(400)
    expect((await request('/auth/login','',null)).status).toBe(400)
  })
})

describe('onboarding pelo HMC',()=>{
  it('identifica os gerentes pré-cadastrados e recusa cadastro livre ou outro perfil no link gerencial',async()=>{
    for(const hmc of ['37100117','37100130','37100109','37103703']){
      const response=await request('/auth/onboarding/manager/lookup','',{hmc})
      expect(response.status).toBe(200)
      const result=await response.json()
      expect(result.person).toMatchObject({completed:false});expect(result.squads).toEqual([])
      expect(result.person).not.toHaveProperty('credentials')
    }
    expect((await request('/auth/onboarding/manager/lookup','',{hmc:'37999998'})).status).toBe(403)
    expect((await request('/auth/onboarding/manager/complete','',{hmc:'37999998',name:'Intruso',confirmed:true,password:'NovaSenha1!',confirmation:'NovaSenha1!'})).status).toBe(403)
  })
  it('conclui acesso gerencial com área preservada, sessão ativa e sem permissões administrativas',async()=>{
    const lookup=await (await request('/auth/onboarding/manager/lookup','',{hmc:'37100130'})).json()
    const input={hmc:'37100130',profileId:lookup.person.id,confirmed:true,password:'GerenteSenha1!',confirmation:'GerenteSenha1!'}
    const response=await request('/auth/onboarding/manager/complete','',input)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({role:'MANAGER',name:'Carlos Alberto Cavigioli',managementArea:'Materiais'})
    const cookie=response.headers.get('set-cookie')!.split(';')[0]
    expect((await request('',cookie)).status).toBe(200)
    expect((await request('/rpc',cookie,{method:'users.save',args:[{}]})).status).toBe(403)
    expect((await request('/auth/onboarding/manager/complete','',input)).status).toBe(409)
    const stored=await readFile(join(dir,'src/mocks/local-db.json'),'utf8')
    expect(stored).not.toContain(input.password)
  })
  it('consulta cadastro existente sem expor credenciais ou dados administrativos',async()=>{
    const saved=await request('/rpc',adminCookie,{method:'users.save',args:[{name:'Pessoa Primeiro Acesso',username:'37119991',email:'',department:'PC',role:'MANAGER',programFunction:'Gerência',active:true}]})
    expect(saved.status).toBe(200)
    const lookup=await request('/auth/onboarding/lookup','',{hmc:'37119991'})
    expect(lookup.status).toBe(200)
    const result=await lookup.json()
    expect(result.person).toMatchObject({name:'Pessoa Primeiro Acesso',completed:false})
    expect(Object.keys(result.person).sort()).toEqual(['completed','id','name'])
    const complete=await request('/auth/onboarding/complete','',{hmc:'37119991',profileId:result.person.id,confirmed:true,password:'NovaSenha1!',confirmation:'NovaSenha1!'})
    expect(complete.status).toBe(200)
    expect(await complete.json()).toMatchObject({id:result.person.id,role:'MANAGER',department:'PC'})
    expect((await request('/auth/onboarding/complete','',{hmc:'37119991',profileId:result.person.id,confirmed:true,password:'OutraSenha1!',confirmation:'OutraSenha1!'})).status).toBe(409)
  })
  it('valida confirmação, força da senha, duplicação e squad antes de gravar',async()=>{
    const input={hmc:'37119992',name:'Pessoa Nova',confirmed:true,password:'NovaSenha1!',confirmation:'NovaSenha1!'}
    for(const changes of [{confirmed:false},{password:'fraca',confirmation:'fraca'},{password:'SenhaSemNumero!',confirmation:'SenhaSemNumero!'},{password:'novasenha1!',confirmation:'novasenha1!'},{password:'NovaSenha123',confirmation:'NovaSenha123'},{confirmation:'Diferente1!'},{squadId:'inexistente'},{role:'ADMIN'}]){
      expect((await request('/auth/onboarding/complete','',{...input,...changes})).status).toBe(400)
    }
    const response=await request('/auth/onboarding/complete','',input)
    expect(response.status).toBe(200)
    const p=await response.json()
    expect(p).toMatchObject({username:input.hmc,name:input.name,role:'SQUAD_MEMBER'})
    expect(p.squadId).toBeUndefined()
    const cookie=response.headers.get('set-cookie')!.split(';')[0]
    expect((await request('/auth/session',cookie)).status).toBe(200)
    expect((await request('',cookie)).status).toBe(403)
    expect((await request('/rpc',cookie,{method:'getSnapshot',args:[]})).status).toBe(403)
    expect((await request('/auth/login','',{username:input.hmc,password:input.password})).status).toBe(200)
    expect((await request('/auth/onboarding/complete','',input)).status).toBe(409)
    expect((await (await request('/auth/onboarding/lookup','',{hmc:input.hmc})).json()).person.completed).toBe(true)
  })
  it('cria participante no squad e impede duas conclusões simultâneas',async()=>{
    const lookup=await (await request('/auth/onboarding/lookup','',{hmc:'37119993'})).json()
    const squadId=lookup.squads[0].id
    const input={hmc:'37119993',name:'Pessoa Com Squad',squadId,confirmed:true,password:'NovaSenha1!',confirmation:'NovaSenha1!'}
    const results=await Promise.all([request('/auth/onboarding/complete','',input),request('/auth/onboarding/complete','',input)])
    expect(results.map(r=>r.status).sort()).toEqual([200,409])
    const response=results.find(r=>r.status===200)!
    const profile=await response.json()
    const snapshot=await (await request('',response.headers.get('set-cookie')!.split(';')[0])).json()
    expect(snapshot.squads.find((s:{id:string})=>s.id===squadId).members).toContainEqual(expect.objectContaining({profileId:profile.id,name:input.name}))
    expect(snapshot.profiles.filter((p:Profile)=>p.username===input.hmc)).toHaveLength(1)
    expect(snapshot.notifications).toEqual([])
    const adminSnapshot=await (await request('',adminCookie)).json()
    const notices=adminSnapshot.notifications.filter((n:{message:string})=>n.message.includes(input.hmc))
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({title:'Novo membro registrado',audience:'ADMIN',href:'/users',read:false})
    const managerLogin=await request('/auth/login','',{username:'37119991',password:'NovaSenha1!'})
    expect(managerLogin.status).toBe(200)
    const managerSnapshot=await (await request('',managerLogin.headers.get('set-cookie')!.split(';')[0])).json()
    expect(managerSnapshot.notifications.some((n:{message:string})=>n.message.includes(input.hmc))).toBe(false)
  })
})
