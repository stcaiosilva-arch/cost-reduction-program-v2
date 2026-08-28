/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../../lib/supabase/client'
import type { Profile } from '../../types/domain'

const DEMO_PROFILE: Profile = { id: 'profile-demo', name: 'Production Control Admin', email: 'pc.admin@demo.local', role: 'ADMIN', department: 'Production Control', active: true }

interface AuthContextValue {
  profile: Profile | null
  user: User | null
  loading: boolean
  isDemo: boolean
  loginDemo: () => void
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

async function resolveProfile(user: User): Promise<Profile> {
  if (!supabase) return { ...DEMO_PROFILE, id: user.id, email: user.email ?? DEMO_PROFILE.email }
  const { data } = await supabase.from('profiles').select('id,name,email,role,active, departments(name), squad_members(squad_id)').eq('id', user.id).maybeSingle()
  if (!data) return { ...DEMO_PROFILE, id: user.id, email: user.email ?? DEMO_PROFILE.email, role: 'VIEWER' }
  const row = data as unknown as { id:string;name:string;email:string;role:Profile['role'];active:boolean;departments?:{name:string}|null;squad_members?:Array<{squad_id:string}> }
  return { id:row.id,name:row.name,email:row.email,role:row.role,department:row.departments?.name??'Não informado',squadId:row.squad_members?.[0]?.squad_id,active:row.active }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(() => localStorage.getItem('crp-demo-session') ? DEMO_PROFILE : null)
  const [loading, setLoading] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      if (data.session?.user) void resolveProfile(data.session.user).then(setProfile).finally(() => setLoading(false))
      else setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) void resolveProfile(session.user).then(setProfile)
      else setProfile(null)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    profile, user, loading, isDemo: !isSupabaseConfigured,
    loginDemo: () => { localStorage.setItem('crp-demo-session', 'true'); setProfile(DEMO_PROFILE) },
    signIn: async (email, password) => {
      if (!supabase) { localStorage.setItem('crp-demo-session', 'true'); setProfile(DEMO_PROFILE); return }
      const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error
    },
    signOut: async () => { if (supabase) await supabase.auth.signOut(); localStorage.removeItem('crp-demo-session'); setProfile(null); setUser(null) },
  }), [profile, user, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider.')
  return context
}
