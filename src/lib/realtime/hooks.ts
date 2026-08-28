import { useEffect } from 'react'
import { supabase } from '../supabase/client'

type RealtimeTable = 'ideas' | 'saving_forecasts' | 'saving_actuals' | 'meeting_actions' | 'notifications'

function useTableRealtime(table: RealtimeTable, onChange?: () => void) {
  useEffect(() => {
    if (!supabase || !onChange) return
    const client = supabase
    const channel = client.channel(`crp-${table}`).on('postgres_changes', { event: '*', schema: 'public', table }, onChange).subscribe()
    return () => { void client.removeChannel(channel) }
  }, [table, onChange])
}

export const useIdeasRealtime = (onChange?: () => void) => useTableRealtime('ideas', onChange)
export const useSavingsRealtime = (onChange?: () => void) => {
  useTableRealtime('saving_forecasts', onChange); useTableRealtime('saving_actuals', onChange)
}
export const useNotificationsRealtime = (onChange?: () => void) => useTableRealtime('notifications', onChange)
