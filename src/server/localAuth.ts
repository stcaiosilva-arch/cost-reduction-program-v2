import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { LocalDatabase } from './localDb'
import type { Profile } from '../types/domain'
import { isUserRole } from '../mocks/authMocks'
import { z } from 'zod'

const ownProfileSchema=z.object({
  name:z.string().trim().min(3).max(150),
  email:z.union([z.literal(''),z.string().trim().email().max(254)]),
  department:z.string().trim().max(150),
}).strict()
const passwordSchema=z.object({currentPassword:z.string().min(1).max(256),newPassword:z.string().min(7).max(256)}).strict()

export interface AuthState {
  credentials:Record<string,string>
  sessions:Record<string,{profileId:string;expires:number;credential:string}>
  onboarding?:Record<string,string>
}
const lifetime=8*60*60*1000
const cookieName='crp_session'
const digest=(value:string)=>createHash('sha256').update(value).digest('hex')
class AuthError extends Error { constructor(public status:number,message:string){super(message)} }
const derive=(password:string,salt:string)=>new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024},(error,key)=>error?reject(error):resolve(key)))
export async function hashPassword(password:string){
  if(password.length<7||password.length>256)throw new Error('A senha deve conter entre 7 e 256 caracteres.')
  const salt=randomBytes(16).toString('hex')
  return `scrypt$${salt}$${(await derive(password,salt)).toString('hex')}`
}
async function verify(password:string,hash?:string){
  const [,salt,key]=(hash??'').split('$')
  const candidate=await derive(password,salt??'crp-invalid-user-salt')
  const expected=key?Buffer.from(key,'hex'):Buffer.alloc(64)
  return candidate.length===expected.length&&timingSafeEqual(candidate,expected)&&Boolean(hash)
}

export class LocalAuth {
  private attempts=new Map<string,{count:number;until:number}>()
  constructor(private db:LocalDatabase,private secureCookies=process.env.CRP_COOKIE_SECURE==='true'){}
  private token(req:IncomingMessage){return req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1)??''}
  private cookie(req:IncomingMessage,res:ServerResponse,token:string,maxAge:number){
    const secure=this.secureCookies||Boolean((req.socket as {encrypted?:boolean}).encrypted)
    res.setHeader('Set-Cookie',`${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure?'; Secure':''}`)
  }
  expiresAt(req:IncomingMessage){return this.db.run(false,d=>d.auth?.sessions[digest(this.token(req))]?.expires??0)}
  async authenticate(req:IncomingMessage,allowPending=false):Promise<Profile>{
    return this.db.run(false,d=>{
      const session=d.auth?.sessions[digest(this.token(req))]
      const profile=session&&d.snapshot.profiles.find(p=>p.id===session.profileId)
      if(!session||session.expires<=Date.now()||!profile?.active||!isUserRole(profile.role)||session.credential!==digest(d.auth?.credentials[profile.id]??''))throw new AuthError(401,'Sessão expirada. Entre novamente.')
      if(profile.role==='SQUAD_MEMBER'&&(!profile.squadId||!d.snapshot.squads.some(s=>s.id===profile.squadId))&&!(allowPending&&d.auth?.onboarding?.[profile.id]))throw new AuthError(403,'Seu cadastro aguarda vínculo com um Squad. Contate o administrador.')
      return profile
    })
  }
  private limit(key:string,max:number){
    const now=Date.now()
    for(const [id,value] of this.attempts)if(value.until<=now)this.attempts.delete(id)
    const value=this.attempts.get(key)??{count:0,until:now+15*60*1000}
    if(value.count>=max||this.attempts.size>=10000)throw new AuthError(429,'Muitas tentativas. Aguarde 15 minutos e tente novamente.')
    value.count++;this.attempts.set(key,value)
  }
  async handle(req:IncomingMessage,res:ServerResponse,path:string,body:()=>Promise<unknown>,json:(value:unknown,status?:number)=>void){
    if(!path.startsWith('/api/local-db/auth/'))return false
    if(req.headers['sec-fetch-site']==='cross-site')throw new AuthError(403,'Origem não autorizada.')
    const managerOnboarding=path.startsWith('/api/local-db/auth/onboarding/manager/')
    if(path==='/api/local-db/auth/session'&&req.method==='GET'){
      try{json(await this.authenticate(req,true))}catch(error){if(error instanceof AuthError&&error.status===401)json(null);else throw error}
      return true
    }
    if((path==='/api/local-db/auth/onboarding/lookup'||path==='/api/local-db/auth/onboarding/manager/lookup')&&req.method==='POST'){
      this.limit('onboarding:'+req.socket.remoteAddress,100)
      const parsed=z.object({hmc:z.string().trim().regex(/^\d{8}$/)}).strict().safeParse(await body())
      if(!parsed.success)throw new AuthError(400,'Informe seu HMC com 8 números.')
      json(await this.db.run(false,d=>{
        const p=d.snapshot.profiles.find(p=>p.username===parsed.data.hmc)
        if(p&&!p.active)throw new AuthError(403,'Cadastro inativo. Contate o administrador.')
        if(managerOnboarding&&(!p||p.role!=='MANAGER'))throw new AuthError(403,'HMC sem cadastro gerencial. Confira o código ou contate o administrador.')
        if(managerOnboarding)return {person:{id:p!.id,name:p!.name,managementArea:p!.managementArea??p!.department,completed:Boolean(d.auth?.onboarding?.[p!.id]||d.auth?.credentials[p!.id])},squads:[]}
        return {person:p?{id:p.id,name:p.name,completed:Boolean(d.auth?.onboarding?.[p.id])}:null,squads:d.snapshot.squads.map(s=>({id:s.id,name:s.name}))}
      }));return true
    }
    if((path==='/api/local-db/auth/onboarding/complete'||path==='/api/local-db/auth/onboarding/manager/complete')&&req.method==='POST'){
      this.limit('onboarding-complete:'+req.socket.remoteAddress,20)
      const parsed=z.object({hmc:z.string().trim().regex(/^\d{8}$/),profileId:z.string().optional(),name:z.string().trim().min(3).max(150).optional(),squadId:z.string().optional(),confirmed:z.literal(true),password:z.string().min(8).max(256).regex(/[A-Z]/).regex(/[0-9]/).regex(/[^\p{L}\p{N}\s]/u),confirmation:z.string()}).strict().safeParse(await body())
      if(!parsed.success)throw new AuthError(400,'Confira os dados e os requisitos da senha.')
      const input=parsed.data
      if(input.password!==input.confirmation)throw new AuthError(400,'As senhas não coincidem.')
      const hash=await hashPassword(input.password),token=randomBytes(32).toString('base64url')
      const profile=await this.db.run(true,d=>{
        const auth=d.auth??={credentials:{},sessions:{}}
        const existing=d.snapshot.profiles.find(p=>p.username===input.hmc)
        if(managerOnboarding&&(!existing||existing.role!=='MANAGER'))throw new AuthError(403,'HMC sem cadastro gerencial. Contate o administrador.')
        if(managerOnboarding&&(input.name||input.squadId))throw new AuthError(400,'Confirme o cadastro gerencial identificado, sem alterar nome ou squad.')
        if(existing&&(!existing.active||existing.id!==input.profileId))throw new AuthError(409,'Confira o HMC e confirme a pessoa identificada.')
        if(existing&&(auth.onboarding?.[existing.id]||existing.role!=='SQUAD_MEMBER'&&auth.credentials[existing.id]))throw new AuthError(409,'Primeiro acesso já concluído. Entre pela tela de login.')
        if(!existing&&input.profileId)throw new AuthError(409,'Cadastro alterado. Consulte seu HMC novamente.')
        if(!existing&&!input.name)throw new AuthError(400,'Informe seu nome completo.')
        const squad=!existing&&input.squadId?d.snapshot.squads.find(s=>s.id===input.squadId):undefined
        if(!existing&&input.squadId&&!squad)throw new AuthError(400,'Selecione um Squad válido.')
        const p:Profile=existing??{id:randomUUID(),username:input.hmc,name:input.name!,email:'',department:'',role:'SQUAD_MEMBER',programFunction:'Squad Member',active:true,...(squad?{squadId:squad.id}:{})}
        if(!existing){
          d.snapshot.profiles.push(p)
          const participantId=randomUUID()
          d.participants.push({id:participantId,profileId:p.id,name:p.name,hmc:input.hmc,department:'',active:true,isScrumMaster:false,aliases:[],squadId:squad?.id??'',squadCode:squad?.id.replace('squad-','').padStart(2,'0')??'',sourceVersion:'onboarding'})
          if(squad)squad.members.push({id:participantId,profileId:p.id,name:p.name,department:'',role:'Squad Member',active:true,joinedAt:new Date().toISOString()})
          ;(d.userAudit??=[]).unshift({id:randomUUID(),actorId:p.id,userId:p.id,at:new Date().toISOString(),action:'created',before:null,after:p})
          d.snapshot.notifications.unshift({id:randomUUID(),title:'Novo membro registrado',message:`${p.name} (HMC ${input.hmc}) criou uma conta. ${squad?`Squad: ${squad.name}.`:'Squad ainda não informado; conclua o vínculo no gerenciamento de usuários.'}`,type:'info',date:new Date().toISOString(),read:false,audience:'ADMIN',href:'/users'})
        }
        auth.credentials[p.id]=hash
        ;(auth.onboarding??={})[p.id]=new Date().toISOString()
        for(const [id,s] of Object.entries(auth.sessions))if(s.profileId===p.id||s.expires<=Date.now())delete auth.sessions[id]
        auth.sessions[digest(token)]={profileId:p.id,expires:Date.now()+lifetime,credential:digest(hash)}
        return p
      })
      this.cookie(req,res,token,lifetime/1000);json(profile);return true
    }
    if(path==='/api/local-db/auth/profile'&&req.method==='POST'){
      const actor=await this.authenticate(req)
      const parsed=ownProfileSchema.safeParse(await body())
      if(!parsed.success)throw new AuthError(400,'Informe nome (3 a 150 caracteres), e-mail válido ou vazio e área (até 150 caracteres).')
      const value=parsed.data
      const profile=await this.db.run(true,d=>{
        const current=d.snapshot.profiles.find(p=>p.id===actor.id)
        const session=d.auth?.sessions[digest(this.token(req))]
        if(!current?.active||!session||session.expires<=Date.now()||session.credential!==digest(d.auth?.credentials[actor.id]??''))throw new AuthError(401,'Sessão expirada. Entre novamente.')
        if(value.email&&d.snapshot.profiles.some(p=>p.id!==actor.id&&(p.email.toLowerCase()===value.email.toLowerCase()||p.username?.toLowerCase()===value.email.toLowerCase())))throw new AuthError(400,'E-mail já utilizado por outro usuário.')
        Object.assign(current,value)
        for(const squad of d.snapshot.squads)for(const member of squad.members)if(member.profileId===actor.id){member.name=current.name;member.department=current.department}
        return current
      })
      json(profile);return true
    }
    if(path==='/api/local-db/auth/password'&&req.method==='POST'){
      const actor=await this.authenticate(req)
      this.limit('password:'+actor.id,5)
      const parsed=passwordSchema.safeParse(await body())
      if(!parsed.success)throw new AuthError(400,'Informe a senha atual e uma nova senha entre 7 e 256 caracteres.')
      const {currentPassword,newPassword}=parsed.data
      const previous=await this.db.run(false,d=>d.auth?.credentials[actor.id])
      if(!await verify(currentPassword,previous))throw new AuthError(400,'Senha atual incorreta.')
      if(currentPassword===newPassword)throw new AuthError(400,'A nova senha deve ser diferente da senha atual.')
      const hash=await hashPassword(newPassword)
      await this.db.run(true,d=>{
        const auth=d.auth!,session=auth.sessions[digest(this.token(req))]
        if(!d.snapshot.profiles.some(p=>p.id===actor.id&&p.active)||!session||session.expires<=Date.now()||auth.credentials[actor.id]!==previous||session.credential!==digest(previous??''))throw new AuthError(401,'Sessão expirada. Entre novamente.')
        auth.credentials[actor.id]=hash
        for(const [id,other] of Object.entries(auth.sessions))if(other.profileId===actor.id&&id!==digest(this.token(req)))delete auth.sessions[id]
        session.credential=digest(hash)
      })
      this.attempts.delete('password:'+actor.id)
      json(null);return true
    }
    if(path==='/api/local-db/auth/logout'&&req.method==='POST'){
      await body()
      await this.db.run(true,d=>{if(d.auth)delete d.auth.sessions[digest(this.token(req))]})
      this.cookie(req,res,'',0);json(null);return true
    }
    if(path==='/api/local-db/auth/login'&&req.method==='POST'){
      const input=await body() as {username?:unknown;password?:unknown}
      if(!input||typeof input.username!=='string'||typeof input.password!=='string'||!input.username.trim()||input.username.length>254||!input.password||input.password.length>256)throw new AuthError(400,'Informe usuário e senha válidos.')
      const username=input.username.trim().toLowerCase(),ip=req.socket.remoteAddress??'local'
      this.limit('ip:'+ip,100);this.limit('user:'+username,5)
      const match=await this.db.run(false,d=>{
        const profile=d.snapshot.profiles.find(p=>p.username?.toLowerCase()===username||Boolean(p.email)&&p.email.toLowerCase()===username)
        return {profile,hash:profile?d.auth?.credentials[profile.id]:undefined}
      })
      const valid=await verify(input.password,match.hash)
      if(!valid||!match.profile?.active||!isUserRole(match.profile.role))throw new AuthError(401,'Usuário ou senha inválidos.')
      const token=randomBytes(32).toString('base64url'),profile=match.profile
      await this.db.run(true,d=>{
        const current=d.snapshot.profiles.find(p=>p.id===profile.id)
        if(!current?.active||d.auth?.credentials[profile.id]!==match.hash)throw new AuthError(401,'Usuário ou senha inválidos.')
        if(current.role==='SQUAD_MEMBER'&&(!current.squadId||!d.snapshot.squads.some(s=>s.id===current.squadId))&&!d.auth?.onboarding?.[current.id])throw new AuthError(403,'Acesso não autorizado. Contate o administrador.')
        const auth=d.auth!
        for(const [id,session] of Object.entries(auth.sessions))if(session.expires<=Date.now())delete auth.sessions[id]
        delete auth.sessions[digest(this.token(req))]
        auth.sessions[digest(token)]={profileId:profile.id,expires:Date.now()+lifetime,credential:digest(match.hash!)}
      })
      this.attempts.delete('user:'+username)
      this.cookie(req,res,token,lifetime/1000);json(profile);return true
    }
    throw new AuthError(404,'Rota não encontrada.')
  }
}
