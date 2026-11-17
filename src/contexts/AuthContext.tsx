import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase/client'
import { isLanShared } from '../lib/dataMode'
import { isUserRole } from '../mocks/authMocks'
import { hasPermission as checkPermission, type Permission } from '../lib/permissions'
import { lanRequest } from '../services/lanTransport'
import type { Profile } from '../types/domain'
import type { UserRole } from '../types/auth'

interface AuthContextValue {
  profile:Profile|null
  user:User|Profile|null
  loading:boolean
  isDemo:boolean
  loginDemo:()=>void
  switchRole:(role:UserRole)=>void
  signIn:(username:string,password:string)=>Promise<void>
  signOut:()=>Promise<void>
  updateProfile:(changes:Pick<Profile,'name'|'email'|'department'>)=>Promise<void>
  changePassword:(currentPassword:string,newPassword:string)=>Promise<void>
  hasRole:(roles:UserRole[])=>boolean
  hasPermission:(permission:Permission)=>boolean
}
const AuthContext=createContext<AuthContextValue|null>(null)
async function resolveProfile(user:User):Promise<Profile>{
  if(!supabase)throw new Error('Autenticação indisponível.')
  const {data,error}=await supabase.from('profiles').select('id,name,email,role,active, departments(name), squad_members(squad_id)').eq('id',user.id).maybeSingle()
  if(error)throw error
  const row=data as unknown as {id:string;name:string;email:string;role:UserRole;active:boolean;departments?:{name:string}|null;squad_members?:{squad_id:string}[]}|null
  if(!row?.active||!isUserRole(row.role))throw new Error('Acesso não autorizado. Contate o administrador.')
  return {id:row.id,name:row.name,email:row.email,role:row.role,active:row.active,department:row.departments?.name??'',squadId:row.squad_members?.[0]?.squad_id}
}
export function AuthProvider({children}:{children:ReactNode}){
  const [profile,setProfile]=useState<Profile|null>(null)
  const [user,setUser]=useState<User|Profile|null>(null)
  const [loading,setLoading]=useState(true)
  useEffect(()=>{
    let active=true,version=0
    const apply=(next:Profile|null)=>{if(active){setProfile(next);setUser(next)}}
    const expired=()=>apply(null)
    window.addEventListener('crp-session-expired',expired)
    if(isLanShared){
      void lanRequest<Profile|null>('/auth/session').then(apply).catch(()=>apply(null)).finally(()=>{if(active)setLoading(false)})
      return()=>{active=false;window.removeEventListener('crp-session-expired',expired)}
    }
    const restore=async(next:User|null)=>{
      const request=++version
      try{const p=next?await resolveProfile(next):null;if(active&&request===version){setProfile(p);setUser(next)}}
      catch{if(active&&request===version)apply(null)}
      finally{if(active&&request===version)setLoading(false)}
    }
    if(!supabase){setLoading(false);return()=>{active=false;window.removeEventListener('crp-session-expired',expired)}}
    void supabase.auth.getSession().then(({data})=>restore(data.session?.user??null))
    const {data:listener}=supabase.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>{if(active)void restore(session?.user??null)})})
    return()=>{active=false;listener.subscription.unsubscribe();window.removeEventListener('crp-session-expired',expired)}
  },[])
  const value=useMemo<AuthContextValue>(()=>({
    profile,user,loading,isDemo:false,
    // Kept for existing sandbox component compatibility; these cannot grant access.
    loginDemo(){},switchRole(){},
    hasRole:roles=>Boolean(profile?.active&&roles.includes(profile.role)),
    hasPermission:permission=>Boolean(profile?.active&&checkPermission(profile.role,permission)),
    async signIn(username,password){
      if(isLanShared){const next=await lanRequest<Profile>('/auth/login','POST',{username,password});setProfile(next);setUser(next);return}
      if(!supabase)throw new Error('Configure o modo LAN_SHARED_JSON para acessar o servidor local.')
      const {data,error}=await supabase.auth.signInWithPassword({email:username,password})
      if(error)throw new Error('Usuário ou senha inválidos.')
      const next=await resolveProfile(data.user);setProfile(next);setUser(data.user)
    },
    async signOut(){
      if(isLanShared)await lanRequest('/auth/logout','POST',{})
      else if(supabase){const {error}=await supabase.auth.signOut();if(error)throw error}
      setProfile(null);setUser(null)
    },
    async updateProfile(changes){
      if(!isLanShared)throw new Error('Edição de perfil disponível no servidor LAN_SHARED_JSON.')
      const next=await lanRequest<Profile>('/auth/profile','POST',changes)
      setProfile(next);setUser(next)
    },
    async changePassword(currentPassword,newPassword){
      if(!isLanShared)throw new Error('Troca de senha disponível no servidor LAN_SHARED_JSON.')
      await lanRequest('/auth/password','POST',{currentPassword,newPassword})
    },
  }),[profile,user,loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(){const value=useContext(AuthContext);if(!value)throw new Error('useAuth deve ser usado dentro de AuthProvider.');return value}
