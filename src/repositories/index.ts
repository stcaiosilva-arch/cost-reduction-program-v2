import { isSupabaseConfigured } from '../lib/supabase/client'
import { MockDataRepository } from './mock.repository'
import { SupabaseDataRepository } from './supabase.repository'
import type { DataRepository } from './contracts'

const requestedProvider = import.meta.env.VITE_DATA_PROVIDER ?? 'mock'

export const activeProviderName = requestedProvider === 'supabase' && isSupabaseConfigured ? 'supabase' : 'mock'
export const dataRepository: DataRepository = activeProviderName === 'supabase' ? new SupabaseDataRepository() : new MockDataRepository()
