import { isSupabaseConfigured } from '../lib/supabase/client'
import { MockDataRepository } from './mock.repository'
import { SupabaseDataRepository } from './supabase.repository'
import { lanRepository } from './lan.repository'
import { isLanShared } from '../lib/dataMode'
import type { DataRepository } from './contracts'

const requestedProvider = import.meta.env.VITE_DATA_MODE === 'SUPABASE_CLOUD' ? 'supabase' : import.meta.env.VITE_DATA_PROVIDER ?? 'mock'

if (requestedProvider === 'supabase' && !isSupabaseConfigured) throw new Error('Configure a URL e a chave publica do Supabase para usar SUPABASE_CLOUD.')
export const activeProviderName = isLanShared ? 'lan' : requestedProvider === 'supabase' && isSupabaseConfigured ? 'supabase' : 'mock'
export const dataRepository: DataRepository = isLanShared ? lanRepository : activeProviderName === 'supabase' ? new SupabaseDataRepository() : new MockDataRepository()
