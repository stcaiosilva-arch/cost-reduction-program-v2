import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../app/providers/AuthProvider'
import { mceRepository } from '../../repositories/mce.repository'
import { supabase } from '../../lib/supabase/client'
import { emptyMceState, type MceConfiguration, type MceSaveMonthRequest } from '../../types/mce'
import { useAppData } from '../../app/providers/DataProvider'
import { scopeMce } from '../../lib/permissions/scope'

export function useMce() {
  const { profile } = useAuth()
  const {data}=useAppData()
  const [state, setState] = useState(emptyMceState)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const sequence = useRef(0)
  const reload = useCallback(async () => {
    const request = ++sequence.current
    try {
      const next = await mceRepository.load()
      if (request === sequence.current) {
        setState(next)
        setError('')
      }
    } catch (reason) {
      if (request === sequence.current)
        setError(
          reason instanceof Error
            ? reason.message
            : String((reason as { message?: string })?.message ?? 'Falha ao carregar MCE.'),
        )
    } finally {
      if (request === sequence.current) setLoading(false)
    }
  }, [])
  useEffect(() => {
    const counter = sequence
    void reload()
    return () => {
      counter.current++
    }
  }, [reload])
  useEffect(() => {
    const refresh=()=>void reload()
    window.addEventListener('lan-db-updated',refresh)
    return()=>window.removeEventListener('lan-db-updated',refresh)
  },[reload])
  useEffect(() => {
    if (!supabase) return
    const client = supabase
    const channel = client
      .channel('mce-monthly')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'saving_forecasts' },
        () => void reload(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'saving_actuals' },
        () => void reload(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mce_month_closures' },
        () => void reload(),
      )
      .subscribe()
    const focus = () => void reload()
    window.addEventListener('focus', focus)
    return () => {
      void client.removeChannel(channel)
      window.removeEventListener('focus', focus)
    }
  }, [reload])
  const manager = Boolean(profile?.active && ['ADMIN'].includes(profile.role))
  const actor = () => {
    if (!profile || !manager) throw new Error('Seu perfil tem acesso somente à consulta do MCE.')
    return profile
  }
  const mutate = async (operation: () => Promise<void>) => {
    try {
      await operation()
      await reload()
      window.dispatchEvent(new Event('mce-updated'))
    } catch (reason) {
      throw reason instanceof Error
        ? reason
        : new Error(String((reason as { message?: string })?.message ?? 'Falha ao salvar MCE.'))
    }
  }
  const configure = (configuration: MceConfiguration) =>
    mutate(() => mceRepository.configure(configuration, actor()))
  const saveMonth = (request: MceSaveMonthRequest) =>
    mutate(() => mceRepository.saveMonth(request, actor()))
  const reopen = (month: string, reason: string, revision: number) =>
    mutate(() => mceRepository.reopen(month, reason, revision, actor()))
  const visibleState=useMemo(()=>profile?.role==='SQUAD_MEMBER'
    ?scopeMce(state,new Set((data?.ideas??[]).map(idea=>idea.id)))
    :state,[state,data?.ideas,profile?.role])
  return {
    state:visibleState,
    loading,
    error,
    reload,
    manager,
    configure,
    saveMonth,
    reopen,
    actorKey: profile?.id ?? 'anonymous',
  }
}
