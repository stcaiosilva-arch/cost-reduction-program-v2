import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
const requestedProvider = import.meta.env.VITE_DATA_PROVIDER ?? 'mock'

export const hasSupabaseCredentials = Boolean(url && anonKey)
export const isSupabaseConfigured = requestedProvider === 'supabase' && hasSupabaseCredentials

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null
