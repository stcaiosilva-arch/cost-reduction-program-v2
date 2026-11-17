import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim()
const requestedProvider = import.meta.env.VITE_DATA_MODE === 'SUPABASE_CLOUD' ? 'supabase' : import.meta.env.VITE_DATA_MODE === 'LAN_SHARED_JSON' ? 'lan' : import.meta.env.VITE_DATA_PROVIDER ?? 'mock'

export const hasSupabaseCredentials = Boolean(url && publishableKey)
export const isSupabaseConfigured = requestedProvider === 'supabase' && hasSupabaseCredentials

export const supabase = isSupabaseConfigured
  ? createClient(url, publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null
