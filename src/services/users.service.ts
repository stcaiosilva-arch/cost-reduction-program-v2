import { activeProviderName } from '../repositories'
import { lanRpc } from './lanTransport'
import { localDb, cacheSnapshot } from '../lib/database/localDb'
import { validateUser, type UserAudit, type UserInput } from '../lib/permissions/userManagement'
import { dataRepository } from '../repositories'
import type { Profile } from '../types/domain'

export async function saveUser(input:UserInput,actor:Profile):Promise<Profile> {
  if(!actor.active||actor.role!=='ADMIN')throw new Error('Somente ADMIN pode gerenciar usuários.')
  if(activeProviderName==='lan')return lanRpc('users.save',input)
  if(activeProviderName==='supabase')throw new Error('O cadastro no Supabase requer a implantação do backend administrativo. Use o piloto LAN para este fluxo.')
  const snapshot=await dataRepository.getSnapshot()
  const value=validateUser(input,snapshot.profiles,snapshot.squads.map(s=>s.id),actor)
  const previous=snapshot.profiles.find(p=>p.id===value.id)
  const profile={...previous,...value,id:previous?.id??crypto.randomUUID()}
  await localDb.transaction('rw',[localDb.profiles,localDb.ideas,localDb.squads,localDb.meetings,localDb.actions,localDb.dashboard,localDb.userAudit],async()=>{
    await cacheSnapshot({...snapshot,profiles:[...snapshot.profiles.filter(p=>p.id!==profile.id),profile]})
    await localDb.userAudit.add({id:crypto.randomUUID(),actorId:actor.id,userId:profile.id,at:new Date().toISOString(),action:previous?'updated':'created',before:previous??null,after:profile})
  })
  return profile
}

export async function getUserAudit(userId:string,actor:Profile):Promise<UserAudit[]> {
  if(!actor.active||actor.role!=='ADMIN')throw new Error('Somente ADMIN pode consultar a auditoria.')
  if(activeProviderName==='lan')return lanRpc('users.audit',userId)
  if(activeProviderName==='supabase')return []
  return (await localDb.userAudit.where('userId').equals(userId).toArray()).sort((a,b)=>b.at.localeCompare(a.at))
}
