import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Bell, BellRing, Check } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { formatDate } from '../../lib/utils/formatters'

export function NotificationsPage(){
  const navigate=useNavigate()
  const {data,loading,error,reload,markNotificationsRead}=useAppData()
  const [busy,setBusy]=useState(false)
  if(loading)return <LoadingState/>
  if(!data)return <ErrorState message={error??'Notificações indisponíveis.'} retry={()=>void reload()}/>
  const unread=data.notifications.filter(item=>!item.read).length

  async function markRead(ids:string[]){
    if(!ids.length)return
    setBusy(true)
    try{await markNotificationsRead(ids)}
    catch(reason){toast.error(reason instanceof Error?reason.message:'Falha ao marcar notificações como lidas.')}
    finally{setBusy(false)}
  }

  return <>
    <PageHeader eyebrow="Central de alertas" title="Notificações" description="Acompanhe alterações, prazos e eventos importantes." actions={<Button variant="secondary" disabled={!unread||busy} onClick={()=>void markRead(data.notifications.filter(item=>!item.read).map(item=>item.id))}><Check size={14}/>Marcar todas como lidas</Button>}/>
    {error&&<div role="alert" className="mb-4"><ErrorState message={error} retry={()=>void reload()}/></div>}
    <div className="stat-strip"><div><span>Não lidas</span><strong>{unread}</strong></div><div><span>Críticas</span><strong>{data.notifications.filter(item=>item.type==='critical'&&!item.read).length}</strong></div><div><span>Atualizações</span><strong>{data.notifications.filter(item=>item.type==='success').length}</strong></div><div><span>Total</span><strong>{data.notifications.length}</strong></div></div>
    <Card>{data.notifications.length===0?<EmptyState title="Nenhuma notificação" description="Novos avisos aparecerão aqui."/>:<div className="space-y-2">{data.notifications.map(item=><button key={item.id} disabled={busy} onClick={()=>{void (async()=>{await markRead(item.read?[]:[item.id]);if(item.href&&/^\/(users|actions|ideas\/[\w-]+|meetings\/[\w-]+)$/.test(item.href))navigate(item.href)})()}} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${item.read?'border-slate-100 bg-white opacity-70':'border-sky-100 bg-sky-50/50'}`}><span className="grid size-10 place-items-center rounded-xl bg-sky-50 text-sky-700">{item.read?<Bell size={17}/>:<BellRing size={17}/>}</span><div className="flex-1"><strong className="block text-[11px] text-slate-700">{item.title}</strong><p className="mt-1 text-[10px] text-slate-500">{item.message}</p></div><small className="text-[9px] text-slate-400">{formatDate(item.date)}</small></button>)}</div>}</Card>
  </>
}

export { UsersPage, UserDetailPage } from './UsersManagement'
export { SettingsPage } from './SettingsPage'
