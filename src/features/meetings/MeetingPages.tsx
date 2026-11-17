import toast from 'react-hot-toast'
import { Can } from '../../components/auth/RoleGuard'
import { useAuth } from '../../app/providers/AuthProvider'
import { hasPermission } from '../../lib/permissions'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, Clock3, FilePlus2, MapPin, Save, UserRound } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card, CardHeader } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/forms/Fields'
import { formatDate } from '../../lib/utils/formatters'
import type { Meeting, MeetingType } from '../../types/domain'

export function MeetingsPage(){
  const {data,loading}=useAppData(),navigate=useNavigate(),[filter,setFilter]=useState('Todos')
  if(loading)return <LoadingState label="Carregando agenda…"/>
  if(!data)return <ErrorState message="Agenda indisponível."/>
  const rows=data.meetings.filter((m)=>filter==='Todos'||m.type===filter).sort((a,b)=>a.date.localeCompare(b.date))
  const upcoming=rows.filter((m)=>m.status==='Agendada'),completed=rows.filter((m)=>m.status==='Concluída')
  return <><PageHeader eyebrow="Ritual de acompanhamento" title="Reuniões" description="Agenda, participantes, pauta, ata e ações conectadas à rotina dos Squads." actions={<Can perform="canCreateIdea"><Button onClick={()=>navigate('/meetings/new')}><FilePlus2 size={15}/>Nova reunião</Button></Can>}/>
    <div className="stat-strip"><div><span>Próximas</span><strong>{upcoming.length}</strong></div><div><span>Concluídas</span><strong>{completed.length}</strong></div><div><span>Follow Ups</span><strong>{data.meetings.filter((m)=>m.type==='Follow Up').length}</strong></div><div><span>Participações</span><strong>{data.meetings.reduce((s,m)=>s+m.participants.length,0)}</strong></div></div>
    <div className="toolbar"><Select className="max-w-48" value={filter} onChange={(e)=>setFilter(e.target.value)}><option>Todos</option><option>Brainstorm</option><option>Out of Doors</option><option>Follow Up</option><option>General</option></Select></div>
    <div className="dashboard-grid"><Card><CardHeader title="Próximas reuniões" subtitle="Agenda confirmada"/><div className="space-y-2">{upcoming.map((meeting)=><MeetingRow key={meeting.id} meeting={meeting} squad={data.squads.find((s)=>s.id===meeting.squadId)?.name??''} onClick={()=>navigate(`/meetings/${meeting.id}`)}/>)}</div></Card><Card><CardHeader title="Reuniões concluídas" subtitle="Atas e decisões recentes"/><div className="space-y-2">{completed.map((meeting)=><MeetingRow key={meeting.id} meeting={meeting} squad={data.squads.find((s)=>s.id===meeting.squadId)?.name??''} onClick={()=>navigate(`/meetings/${meeting.id}`)}/>)}</div></Card></div>
  </>
}

function MeetingRow({meeting,squad,onClick}:{meeting:Meeting;squad:string;onClick:()=>void}){return <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left hover:border-sky-200 hover:bg-sky-50/40"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><CalendarDays size={18}/></span><div className="min-w-0 flex-1"><strong className="block truncate text-[11px] text-slate-700">{meeting.title}</strong><small className="mt-1 block text-[9px] text-slate-400">{formatDate(meeting.date)} · {meeting.time} · {squad}</small></div><Badge>{meeting.type}</Badge><ChevronRight size={14} className="text-slate-400"/></button>}

export function MeetingDetailPage(){
  const {meetingId}=useParams(),{data,loading}=useAppData(),navigate=useNavigate()
  if(loading)return <LoadingState/>
  const meeting=data?.meetings.find((m)=>m.id===meetingId)
  if(!meeting)return <ErrorState message="Reunião não encontrada."/>
  const squad=data?.squads.find((s)=>s.id===meeting.squadId), actions=data?.actions.filter((a)=>a.meetingId===meeting.id)??[]
  return <><div className="mb-4"><Button variant="ghost" onClick={()=>navigate('/meetings')}><ArrowLeft size={15}/>Voltar para reuniões</Button></div><div className="detail-hero"><div className="detail-meta"><Badge>{meeting.status}</Badge><Badge tone="blue">{meeting.type}</Badge></div><h1>{meeting.title}</h1><p>{squad?.name} · {formatDate(meeting.date)} às {meeting.time}</p></div>
    <div className="detail-columns"><div className="space-y-4"><Card><CardHeader title="Pauta" subtitle="Tópicos planejados"/><div className="space-y-2">{meeting.agenda.map((item,index)=><div key={item} className="flex gap-3 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600"><span className="font-black text-sky-700">{index+1}</span>{item}</div>)}</div></Card><Card><CardHeader title="Notas e ata" subtitle="Registro estruturado da reunião"/><h4 className="mb-2 text-[10px] font-bold uppercase text-slate-400">Notas</h4><p className="text-[11px] leading-5 text-slate-600">{meeting.notes}</p><h4 className="mb-2 mt-5 text-[10px] font-bold uppercase text-slate-400">Ata</h4><p className="text-[11px] leading-5 text-slate-600">{meeting.minutes}</p></Card><Card><CardHeader title="Ações geradas" subtitle={`${actions.length} registros vinculados`}/>{actions.map((action)=><div key={action.id} className="flex items-center gap-3 border-b border-slate-100 py-3 last:border-0"><CheckCircle2 size={15} className="text-sky-600"/><div className="flex-1"><strong className="block text-[11px] text-slate-700">{action.description}</strong><small className="text-[9px] text-slate-400">{action.owner} · prazo {formatDate(action.dueDate)}</small></div><Badge>{action.status}</Badge></div>)}</Card></div>
      <div className="space-y-4"><Card><CardHeader title="Informações"/><div className="info-list grid-cols-1"><div><span>Data e horário</span><strong className="flex items-center gap-2"><Clock3 size={14}/>{formatDate(meeting.date)} · {meeting.time}</strong></div><div><span>Squad</span><strong className="flex items-center gap-2"><MapPin size={14}/>{squad?.name}</strong></div><div><span>Tipo</span><strong>{meeting.type}</strong></div></div></Card><Card><CardHeader title="Participantes" subtitle={`${meeting.participants.length} confirmados`}/><div className="space-y-2">{meeting.participants.map((name)=><div key={name} className="flex items-center gap-2 text-[10px] text-slate-600"><span className="grid size-7 place-items-center rounded-full bg-sky-50 text-sky-700"><UserRound size={13}/></span>{name}</div>)}</div></Card></div></div>
  </>
}

export function MeetingFormPage(){
  const {profile}=useAuth()
  const {data,loading,addMeeting}=useAppData(),navigate=useNavigate(),[saving,setSaving]=useState(false)
  const [form,setForm]=useState({title:'',squadId:'squad-1',type:'Follow Up' as MeetingType,date:'2026-09-01',time:'09:00',agenda:'Revisão das ideias prioritárias\nPendências de validação\nPróximos marcos',participants:'',notes:''})
  if(loading)return <LoadingState/>
  if(!data)return <ErrorState message="Dados indisponíveis."/>
  const submit=async(event:FormEvent)=>{event.preventDefault();setSaving(true);try{const meeting:Meeting={id:`meeting-${crypto.randomUUID()}`,title:form.title,squadId:form.squadId,type:form.type,date:form.date,time:form.time,participants:form.participants.split(',').map((v)=>v.trim()).filter(Boolean),agenda:form.agenda.split('\n').filter(Boolean),notes:form.notes,minutes:'Ata a ser preenchida após a reunião.',status:'Agendada'};await addMeeting(meeting);navigate(`/meetings/${meeting.id}`)}catch(error){toast.error(error instanceof Error?error.message:'Falha ao salvar reuniao.')}finally{setSaving(false)}}
  return <><PageHeader eyebrow="Agenda do programa" title="Nova reunião" description="Registre o ritual, participantes e pauta. As ações poderão ser criadas a partir da ata." actions={<Button variant="ghost" onClick={()=>navigate(-1)}><ArrowLeft size={15}/>Cancelar</Button>}/><form onSubmit={event=>void submit(event)}><Card><div className="form-grid"><Field label="Título" required><Input required value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})} placeholder="Ex.: Follow Up — SQUAD 06"/></Field><Field label="Squad"><Select value={form.squadId} onChange={(e)=>setForm({...form,squadId:e.target.value})}>{data.squads.filter(s=>profile&&(hasPermission(profile.role,'canEditAllSquads')||s.id===profile.squadId)).map((s)=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field><Field label="Tipo"><Select value={form.type} onChange={(e)=>setForm({...form,type:e.target.value as MeetingType})}><option>Brainstorm</option><option>Out of Doors</option><option>Follow Up</option><option>General</option></Select></Field><div className="grid grid-cols-2 gap-3"><Field label="Data"><Input type="date" value={form.date} onChange={(e)=>setForm({...form,date:e.target.value})}/></Field><Field label="Horário"><Input type="time" value={form.time} onChange={(e)=>setForm({...form,time:e.target.value})}/></Field></div><Field label="Participantes"><Textarea value={form.participants} onChange={(e)=>setForm({...form,participants:e.target.value})} placeholder="Separe os nomes por vírgula"/></Field><Field label="Pauta"><Textarea value={form.agenda} onChange={(e)=>setForm({...form,agenda:e.target.value})} placeholder="Um tópico por linha"/></Field><Field label="Notas iniciais"><Textarea value={form.notes} onChange={(e)=>setForm({...form,notes:e.target.value})}/></Field></div><div className="mt-5 flex justify-end gap-2"><Button variant="secondary" type="button" onClick={()=>navigate(-1)}>Cancelar</Button><Button disabled={saving}><Save size={15}/>Salvar reunião</Button></div></Card></form></>
}
