import { getLocalImportPayload, localDb } from '../lib/database/localDb'
import { calculateActual, generateForecasts, validateConfiguration } from '../lib/mce/calculations'
import { supabase } from '../lib/supabase/client'
import type { Profile } from '../types/domain'
import type { MceActual, MceConfiguration, MceEvent, MceRepository, MceSaveMonthRequest, MceState } from '../types/mce'
import { isSupabaseConfigured } from '../lib/supabase/client'
import { isLanShared } from '../lib/dataMode'
import { lanRpc } from '../services/lanTransport'

const MANAGER_ROLES = new Set<Profile['role']>(['ADMIN'])
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-01$/

function requireManager(actor: Profile) {
  if (!actor.active || !MANAGER_ROLES.has(actor.role)) throw new Error('Somente gestores financeiros podem alterar o fechamento MCE.')
}

function requireMonth(month: string) {
  if (!MONTH_PATTERN.test(month)) throw new Error('O mês de referência deve usar o formato YYYY-MM-01.')
}

function event(action: string, actor: Profile, month: string | null, ideaId: string | null, reason = '', payload?: Record<string, unknown>): MceEvent {
  return { id: crypto.randomUUID(), month, ideaId, action, actor: actor.name, at: new Date().toISOString(), reason, payload }
}

export class LocalMceRepository implements MceRepository {
  async load(): Promise<MceState> {
    const [configurations, managedForecasts, managedActuals, closures, events, payload, ideas] = await Promise.all([
      localDb.mceConfigurations.toArray(), localDb.mceForecasts.toArray(), localDb.mceActuals.toArray(),
      localDb.mceClosures.toArray(), localDb.mceEvents.orderBy('at').reverse().toArray(), getLocalImportPayload(), localDb.ideas.toArray(),
    ])
    const ideaByMbi = new Map(ideas.flatMap((idea) => idea.mbiId ? [[idea.mbiId.trim().toLowerCase(), idea.id] as const] : []))
    const forecastKeys = new Set(managedForecasts.map((row) => `${row.ideaId}|${row.month}`))
    const actualKeys = new Set(managedActuals.map((row) => `${row.ideaId}|${row.month}`))
    const legacyForecasts = (payload?.forecasts ?? []).flatMap((row) => {
      const ideaId = ideaByMbi.get(String(row.idea_mbi_id ?? '').trim().toLowerCase()), month = String(row.reference_month ?? '').slice(0,7) + '-01'
      if (!ideaId || !MONTH_PATTERN.test(month) || forecastKeys.has(`${ideaId}|${month}`)) return []
      const forecast = Number(row.forecast_value ?? 0), carryOver = Number(row.carry_over_value ?? 0)
      return [{ ideaId, month, plannedVolume:Number(row.planned_volume ?? 0), savingPerUnit:Number(row.saving_per_unit ?? 0), planned:forecast + carryOver, carryOver, method:'direct' as const, basis:null }]
    })
    const legacyActuals = (payload?.actuals ?? []).flatMap((row) => {
      const ideaId = ideaByMbi.get(String(row.idea_mbi_id ?? '').trim().toLowerCase()), month = String(row.reference_month ?? '').slice(0,7) + '-01'
      if (!ideaId || !MONTH_PATTERN.test(month) || actualKeys.has(`${ideaId}|${month}`) || forecastKeys.has(`${ideaId}|${month}`)) return []
      const actual = Number(row.actual_value ?? 0)
      return [{ ideaId, month, volume:null, directValue:actual, resolution:'entered' as const, overrideValue:null, reason:'', notes:'Importação legada', savingPerUnit:Number(row.saving_per_unit ?? 0), actual }]
    })
    const forecasts = [...legacyForecasts, ...managedForecasts], actuals = [...legacyActuals, ...managedActuals]
    return { configurations, forecasts, actuals, closures, events }
  }

  async configure(configuration: MceConfiguration, actor: Profile): Promise<void> {
    requireManager(actor)
    const errors = validateConfiguration(configuration)
    if (errors.length) throw new Error(errors.join(' '))
    const forecasts = generateForecasts(configuration)
    await localDb.transaction('rw', [localDb.ideas, localDb.mceConfigurations, localDb.mceForecasts, localDb.mceActuals, localDb.mceClosures, localDb.mceEvents], async () => {
      if (!await localDb.ideas.get(configuration.ideaId)) throw new Error('Ideia não encontrada.')
      const closures = new Map((await localDb.mceClosures.toArray()).map((row) => [row.month, row]))
      const current = await localDb.mceForecasts.where('ideaId').equals(configuration.ideaId).toArray()
      const openKeys = current.filter((row) => closures.get(row.month)?.status !== 'closed').map((row) => [row.ideaId, row.month] as [string, string])
      if (openKeys.length) await localDb.mceForecasts.bulkDelete(openKeys)
      const writable = forecasts.filter((row) => closures.get(row.month)?.status !== 'closed')
      if (writable.length) await localDb.mceForecasts.bulkPut(writable)
      const affected = new Set([...openKeys.map((key) => key[1]), ...writable.map((row) => row.month)])
      // A changed plan invalidates open actual calculations, never closed snapshots.
      for (const month of affected) {
        await localDb.mceActuals.delete([configuration.ideaId, month])
        const closure = closures.get(month)
        await localDb.mceClosures.put({ month, status: 'draft', revision: (closure?.revision ?? 0) + 1, closedAt: null, closedBy: null, updatedAt: new Date().toISOString() })
      }
      const before = await localDb.mceConfigurations.get(configuration.ideaId)
      await localDb.mceConfigurations.put(configuration)
      await localDb.ideas.update(configuration.ideaId, { actualImplementation: configuration.epiDate })
      await localDb.mceEvents.add(event('configuration_saved', actor, null, configuration.ideaId, '', { before:before ?? null, after:configuration }))
    })
  }

  async saveMonth(request: MceSaveMonthRequest, actor: Profile): Promise<void> {
    requireManager(actor); requireMonth(request.month)
    if (!Number.isInteger(request.expectedRevision) || request.expectedRevision < 0) throw new Error('A revisão esperada deve ser um inteiro não negativo.')
    await localDb.transaction('rw', [localDb.ideas, localDb.importState, localDb.mceConfigurations, localDb.mceForecasts, localDb.mceActuals, localDb.mceClosures, localDb.mceEvents], async () => {
      const payload = (await localDb.importState.get('latest'))?.payload
      const ideas = await localDb.ideas.toArray()
      const ideaByMbi = new Map(ideas.flatMap((idea) => idea.mbiId ? [[idea.mbiId.trim().toLowerCase(), idea.id] as const] : []))
      const managed = new Set((await localDb.mceForecasts.where('month').equals(request.month).toArray()).map((row) => row.ideaId))
      const hasUnmanaged = (payload?.forecasts ?? []).some((row) => {
        const ideaId = ideaByMbi.get(String(row.idea_mbi_id ?? '').trim().toLowerCase())
        return String(row.reference_month ?? '').startsWith(request.month.slice(0,7)) && Boolean(ideaId) && !managed.has(ideaId!)
      })
      if (hasUnmanaged) throw new Error('Existem forecasts legados sem base de cálculo. Configure essas ideias antes de salvar ou fechar o mês.')
      const closure = await localDb.mceClosures.get(request.month)
      const revision = closure?.revision ?? 0
      if (closure?.status === 'closed') {
        if (request.close && revision === request.expectedRevision + 1) {
          const saved = await localDb.mceActuals.where('month').equals(request.month).toArray()
          const forecasts = await localDb.mceForecasts.where('month').equals(request.month).toArray()
          const same = saved.length === request.entries.length && request.entries.every((entry) => {
            const forecast = forecasts.find((row) => row.ideaId === entry.ideaId)
            return forecast && JSON.stringify(saved.find((row) => row.ideaId === entry.ideaId)) === JSON.stringify(calculateActual(forecast, entry))
          })
          if (same) return
        }
        throw new Error('O mês está fechado e precisa ser reaberto antes de qualquer alteração.')
      }
      if (revision !== request.expectedRevision) throw new Error('Este mês foi alterado por outro usuário. Recarregue os dados antes de continuar.')
      const forecasts = await localDb.mceForecasts.where('month').equals(request.month).toArray()
      if (request.close && forecasts.length===0) throw new Error('Não há ideias elegíveis para fechar neste mês.')
      const byIdea = new Map(request.entries.map((entry) => [entry.ideaId, entry]))
      if (byIdea.size !== request.entries.length) throw new Error('Há mais de uma entrada para a mesma ideia neste mês.')
      const eligible = new Set(forecasts.map((row) => row.ideaId))
      const extra = request.entries.find((entry) => !eligible.has(entry.ideaId))
      if (extra) throw new Error('Existe uma entrada sem forecast elegível para o mês.')
      if (request.close) {
        const missing = forecasts.find((row) => !byIdea.has(row.ideaId))
        if (missing) throw new Error('Todas as ideias elegíveis precisam de uma entrada ou resolução explícita antes do fechamento.')
      }
      const actuals: MceActual[] = request.entries.map((entry) => {
        const forecast = forecasts.find((row) => row.ideaId === entry.ideaId)
        if (!forecast) throw new Error('Forecast não encontrado para uma das entradas.')
        return calculateActual(forecast, entry)
      })
      const before = await localDb.mceActuals.where('month').equals(request.month).toArray()
      await localDb.mceActuals.where('month').equals(request.month).delete()
      if (actuals.length) await localDb.mceActuals.bulkPut(actuals)
      const now = new Date().toISOString()
      await localDb.mceClosures.put({ month: request.month, status: request.close ? 'closed' : 'draft', revision: revision + 1, closedAt: request.close ? now : null, closedBy: request.close ? actor.name : null, updatedAt: now })
      await localDb.mceEvents.add(event(request.close ? 'month_closed' : 'month_saved', actor, request.month, null, '', { before, after:actuals }))
    })
  }

  async reopen(month: string, reason: string, expectedRevision: number, actor: Profile): Promise<void> {
    requireManager(actor); requireMonth(month)
    if (!reason.trim()) throw new Error('Informe o motivo da reabertura.')
    await localDb.transaction('rw', [localDb.mceClosures, localDb.mceEvents], async () => {
      const closure = await localDb.mceClosures.get(month)
      if (!closure || closure.status !== 'closed') throw new Error('Somente um mês fechado pode ser reaberto.')
      if (closure.revision !== expectedRevision) throw new Error('Este mês foi alterado por outro usuário. Recarregue os dados antes de continuar.')
      await localDb.mceClosures.put({ ...closure, status: 'draft', revision: closure.revision + 1, closedAt: null, closedBy: null, updatedAt: new Date().toISOString() })
      const after = { ...closure, status:'draft' as const, revision:closure.revision + 1, closedAt:null, closedBy:null }
      await localDb.mceEvents.add(event('month_reopened', actor, month, null, reason.trim(), { before:closure, after }))
    })
  }
}

class SupabaseMceRepository implements MceRepository {
  private client() { if (!supabase) throw new Error('Supabase não configurado.'); return supabase }
  async load(): Promise<MceState> {
    const { data, error } = await this.client().rpc('mce_load'); if (error) throw error; return data as unknown as MceState
  }
  async configure(configuration: MceConfiguration, actor: Profile): Promise<void> {
    void actor
    const { error } = await this.client().rpc('mce_configure', { configuration }); if (error) throw error
  }
  async saveMonth(request: MceSaveMonthRequest, actor: Profile): Promise<void> {
    void actor
    const { error } = await this.client().rpc('mce_save_month', { request }); if (error) throw error
  }
  async reopen(month: string, reason: string, expectedRevision: number, actor: Profile): Promise<void> {
    void actor
    const { error } = await this.client().rpc('mce_reopen_month', { reference_month: month, reason, expected_revision: expectedRevision }); if (error) throw error
  }
}

const localRepository = new LocalMceRepository()
const supabaseRepository = new SupabaseMceRepository()
const lanMceRepository:MceRepository = {
  load:()=>lanRpc('mce.load'),
  configure:(configuration)=>lanRpc('mce.configure',configuration),
  saveMonth:(request)=>lanRpc('mce.saveMonth',request),
  reopen:(month,reason,expectedRevision)=>lanRpc('mce.reopen',month,reason,expectedRevision),
}
const selectedRepository = () => isLanShared ? lanMceRepository : isSupabaseConfigured ? supabaseRepository : localRepository

// Resolve lazily so repositories/index.ts may safely re-export this instance.
export const mceRepository: MceRepository = {
  load: () => selectedRepository().load(),
  configure: (configuration, actor) => selectedRepository().configure(configuration, actor),
  saveMonth: (request, actor) => selectedRepository().saveMonth(request, actor),
  reopen: (month, reason, expectedRevision, actor) => selectedRepository().reopen(month, reason, expectedRevision, actor),
}
