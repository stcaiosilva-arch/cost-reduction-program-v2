import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, Pencil, Plus, Search, ShieldCheck, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { useAuth } from '../../app/providers/AuthProvider'
import { Field, Input, Select } from '../../components/forms/Fields'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { PageHeader } from '../../components/ui/PageHeader'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { Modal } from '../../components/ui/Modal'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { ROLE_LABELS, normalizeRole } from '../../mocks/authMocks'
import { saveUser, getUserAudit } from '../../services/users.service'
import type { Profile } from '../../types/domain'
import type { UserInput, UserAudit } from '../../lib/permissions/userManagement'
import { activeProviderName } from '../../repositories'

const blank:UserInput={name:'',username:'',email:'',department:'',role:'SQUAD_MEMBER',programFunction:'Squad Member',squadId:'',active:true}
const roleLabel=(p:Profile)=>ROLE_LABELS[normalizeRole(p.role)]
const userInput=(user:Profile):UserInput=>({id:user.id,name:user.name,username:user.username??'',email:user.email,department:user.department,role:normalizeRole(user.role),programFunction:user.programFunction??(user.role==='ADMIN'?'Key Person':user.role==='SQUAD_MEMBER'?'Squad Member':'Gerência'),squadId:user.squadId??'',active:user.active})

function EditableChip({label,value,text,tone,options,disabled,onChange}:{label:string;value:string;text:string;tone:string;options:{value:string;label:string}[];disabled:boolean;onChange:(value:string)=>void}){
  return <span className={`relative inline-flex items-center gap-1 rounded-full p-1 focus-within:ring-2 focus-within:ring-sky-500 ${disabled?'opacity-60':''}`} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <Badge tone={tone}>{text}</Badge><ChevronDown size={12} aria-hidden="true"/>
    <select aria-label={label} value={value} disabled={disabled} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" onChange={e=>onChange(e.target.value)}>{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>
  </span>
}

function UserEditor({user,onClose,onSaved}:{user:Profile|null;onClose:()=>void;onSaved:()=>void}) {
  const {profile}=useAuth(),{data}=useAppData()
  const [values,setValues]=useState<UserInput>(user?userInput(user):blank)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const change=<K extends keyof UserInput>(key:K,value:UserInput[K])=>setValues(v=>({...v,[key]:value}))
  async function submit(event:FormEvent){
    event.preventDefault();if(!profile||busy)return
    setBusy(true);setError('')
    try{await saveUser(values,profile);toast.success(user?'Usuário atualizado.':'Usuário cadastrado.');onSaved()}
    catch(reason){setError(reason instanceof Error?reason.message:'Falha ao salvar usuário.')}
    finally{setBusy(false)}
  }
  return <Modal open title={user?'Editar usuário':'Cadastrar usuário'} onClose={()=>{if(!busy)onClose()}}><form onSubmit={e=>void submit(e)}>
    <div className="form-grid">
      <Field label="Nome completo" required><Input autoFocus required minLength={3} maxLength={150} value={values.name} onChange={e=>change('name',e.target.value)}/></Field>
      <Field label="Código HMC (login)" required><Input required minLength={3} maxLength={60} pattern="[a-z0-9][a-z0-9._\-]*" placeholder="Registro Hyundai" autoCapitalize="none" value={values.username} onChange={e=>change('username',e.target.value.toLowerCase())}/></Field>
      <Field label="E-mail institucional (opcional)"><Input type="email" value={values.email} onChange={e=>change('email',e.target.value)}/></Field>
      <Field label="Departamento"><Input maxLength={150} value={values.department} onChange={e=>change('department',e.target.value)}/></Field>
      <Field label="Perfil de acesso" required><Select value={values.role} onChange={e=>{const role=e.target.value as UserInput['role'];setValues(v=>({...v,role,programFunction:role==='ADMIN'?'Key Person':role==='MANAGER'?'Gerência':'Squad Member',squadId:role==='SQUAD_MEMBER'?v.squadId:''}))}}>{Object.entries(ROLE_LABELS).map(([role,label])=><option key={role} value={role}>{label} · {role}</option>)}</Select></Field>
      <Field label="Função no programa"><Select disabled={values.role!=='SQUAD_MEMBER'} value={values.programFunction} onChange={e=>change('programFunction',e.target.value as UserInput['programFunction'])}>{(values.role==='SQUAD_MEMBER'?['Scrum Master','Squad Member']:[values.role==='ADMIN'?'Key Person':'Gerência']).map(f=><option key={f}>{f}</option>)}</Select></Field>
      <Field label="Squad" required={values.role==='SQUAD_MEMBER'}><Select required={values.role==='SQUAD_MEMBER'} disabled={values.role!=='SQUAD_MEMBER'} value={values.squadId??''} onChange={e=>change('squadId',e.target.value)}><option value="">{values.role==='SQUAD_MEMBER'?'Selecione um Squad':'Acesso a todos os Squads'}</option>{data?.squads.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
      <Field label="Status"><Select value={values.active?'active':'inactive'} onChange={e=>change('active',e.target.value==='active')}><option value="active">Ativo</option><option value="inactive">Inativo</option></Select></Field>
    </div>
    <p className="my-4 text-xs text-slate-500">Use o código HMC como login. O cadastro define o perfil e as permissões; para entrar no app, o usuário também precisa de uma senha provisionada no servidor local. Esta tela não define nem redefine senhas.</p>
    {error&&<p role="alert" className="my-3 text-sm text-red-700">{error}</p>}
    <div className="flex justify-end gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button><Button disabled={busy||activeProviderName==='supabase'}>{busy?'Salvando…':'Salvar usuário'}</Button></div>
  </form></Modal>
}

export function UsersPage(){
  const {data,loading,reload}=useAppData(),{profile}=useAuth(),navigate=useNavigate()
  const [query,setQuery]=useState(''),[role,setRole]=useState('all'),[status,setStatus]=useState('all'),[squad,setSquad]=useState('all'),[creating,setCreating]=useState(false)
  const [editing,setEditing]=useState<Profile|null>(null),[savingId,setSavingId]=useState<string|null>(null),[inlineError,setInlineError]=useState('')
  const [savedProfiles,setSavedProfiles]=useState<Record<string,{before:Profile;after:Profile}>>({})
  if(!profile?.active||profile.role!=='ADMIN')return <ErrorState message="Área exclusiva do ADMIN."/>
  if(loading&&!data)return <LoadingState/>
  if(!data)return <ErrorState message="Usuários indisponíveis."/>
  const profiles=data.profiles.map(p=>savedProfiles[p.id]?.before===p?savedProfiles[p.id].after:p)
  const rows=profiles.filter(p=>(role==='all'||normalizeRole(p.role)===role)&&(status==='all'||p.active===(status==='active'))&&(squad==='all'||p.squadId===squad)&&`${p.name} ${p.username??''} ${p.email}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  const disabled=Boolean(savingId)||activeProviderName==='supabase'
  async function updateInline(user:Profile,changes:Partial<UserInput>){
    if(!profile||savingId)return
    setInlineError('')
    const next={...userInput(user),...changes}
    if(next.role==='SQUAD_MEMBER'&&!data?.squads.some(s=>s.id===next.squadId)){
      setEditing({...user,...next});return
    }
    if(!next.username){setInlineError(`Defina o código HMC de ${user.name} no detalhe antes de editar pela tabela.`);return}
    setSavingId(user.id)
    try{
      const saved=await saveUser(next,profile)
      const before=data?.profiles.find(p=>p.id===saved.id)
      if(before)setSavedProfiles(current=>({...current,[saved.id]:{before,after:saved}}))
      toast.success('Usuário atualizado.')
      await reload()
    }catch(reason){setInlineError(reason instanceof Error?reason.message:'Falha ao salvar alteração.')}
    finally{setSavingId(null)}
  }
  const columns:Column<Profile>[]=[
    {key:'name',header:'Nome / usuário',render:p=><div><strong>{p.name}</strong><div className="table-secondary">{p.username??'Usuário a definir'}</div></div>},
    {key:'email',header:'E-mail',render:p=>p.email||'—'},
    {key:'role',header:'Perfil',render:p=><EditableChip label={`Perfil de ${p.name}`} value={p.role} text={roleLabel(p)} tone="blue" disabled={disabled||p.id===profile.id} options={Object.entries(ROLE_LABELS).map(([value,label])=>({value,label}))} onChange={value=>{const role=value as UserInput['role'];void updateInline(p,{role,programFunction:role==='ADMIN'?'Key Person':role==='MANAGER'?'Gerência':'Squad Member',squadId:role==='SQUAD_MEMBER'?p.squadId:''})}}/>},
    {key:'function',header:'Função no programa',render:p=>p.role==='SQUAD_MEMBER'?<EditableChip label={`Função de ${p.name}`} value={p.programFunction??'Squad Member'} text={p.programFunction??'Squad Member'} tone={p.programFunction==='Scrum Master'?'purple':'gray'} disabled={disabled} options={['Squad Member','Scrum Master'].map(value=>({value,label:value}))} onChange={value=>void updateInline(p,{programFunction:value as UserInput['programFunction']})}/>:<Badge tone="gray">{p.programFunction??roleLabel(p)}</Badge>},
    {key:'squad',header:'Squad',render:p=>p.role==='SQUAD_MEMBER'?<EditableChip label={`Squad de ${p.name}`} value={p.squadId??''} text={data.squads.find(s=>s.id===p.squadId)?.name??'Selecione um Squad'} tone="gray" disabled={disabled} options={[{value:'',label:'Selecione um Squad'},...data.squads.map(s=>({value:s.id,label:s.name}))]} onChange={value=>{if(value)void updateInline(p,{squadId:value})}}/>:'Todos'},
    {key:'status',header:'Status',render:p=><EditableChip label={`Status de ${p.name}`} value={p.active?'active':'inactive'} text={p.active?'Ativo':'Inativo'} tone={p.active?'green':'gray'} disabled={disabled||p.id===profile.id} options={[{value:'active',label:'Ativo'},{value:'inactive',label:'Inativo'}]} onChange={value=>void updateInline(p,{active:value==='active'})}/>},
    {key:'edit',header:'',render:p=><Button variant="ghost" aria-label={`Abrir ${p.name}`} onClick={()=>navigate(`/users/${p.id}`)}><Pencil size={14}/></Button>},
  ]
  return <><PageHeader eyebrow="Administração do Programa" title="Gerenciamento de Usuários" description="Identidade, participação no Squad e permissões de acesso." actions={<Button disabled={activeProviderName==='supabase'} onClick={()=>setCreating(true)}><Plus size={15}/>Cadastrar usuário</Button>}/>
    <div className="stat-strip"><div><Users size={18}/><span>Usuários ativos</span><strong>{profiles.filter(p=>p.active).length}</strong></div><div><ShieldCheck size={18}/><span>Key Persons ativos</span><strong>{profiles.filter(p=>p.active&&p.role==='ADMIN').length}</strong></div><div><span>Participantes</span><strong>{profiles.filter(p=>p.role==='SQUAD_MEMBER').length}</strong></div><div><span>Gerência</span><strong>{profiles.filter(p=>p.role==='MANAGER').length}</strong></div></div>
    <p className="mb-3 text-xs text-slate-500">Clique nos chips para alterar perfil, função, squad ou status. Cada alteração é salva automaticamente. Seu próprio acesso administrativo fica protegido.</p>
    {inlineError&&<p role="alert" className="mb-3 text-sm text-red-700">{inlineError}</p>}
    {savingId&&<p role="status" className="mb-3 text-sm text-sky-700">Salvando alteração…</p>}
    <Card><div className="toolbar flex-wrap"><Field label="Buscar usuário"><div className="flex items-center gap-2"><Search size={16}/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome, usuário ou e-mail"/></div></Field><Field label="Perfil"><Select value={role} onChange={e=>setRole(e.target.value)}><option value="all">Todos os perfis</option>{Object.entries(ROLE_LABELS).map(([r,l])=><option key={r} value={r}>{l}</option>)}</Select></Field><Field label="Squad"><Select value={squad} onChange={e=>setSquad(e.target.value)}><option value="all">Todos os Squads</option>{data.squads.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field><Field label="Status"><Select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Todos</option><option value="active">Ativos</option><option value="inactive">Inativos</option></Select></Field></div><DataTable label="Usuários do programa" columns={columns} rows={rows} empty="Nenhum usuário encontrado." onRowClick={p=>navigate(`/users/${p.id}`)}/></Card>
    {editing&&<UserEditor user={editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);setSavedProfiles({});void reload()}}/>}
    {creating&&<UserEditor user={null} onClose={()=>setCreating(false)} onSaved={()=>{setCreating(false);void reload()}}/>}
  </>
}

export function UserDetailPage(){
  const {userId}=useParams(),{data,loading,reload}=useAppData(),{profile}=useAuth(),navigate=useNavigate()
  const [editing,setEditing]=useState(false),[audit,setAudit]=useState<UserAudit[]>([]),[auditError,setAuditError]=useState('')
  useEffect(()=>{if(!userId||!profile||profile.role!=='ADMIN')return;let cancelled=false;getUserAudit(userId,profile).then(rows=>{if(!cancelled)setAudit(rows)}).catch(reason=>{if(!cancelled)setAuditError(reason instanceof Error?reason.message:'Falha na auditoria.')});return()=>{cancelled=true}},[userId,profile,data])
  if(!profile?.active||profile.role!=='ADMIN')return <ErrorState message="Área exclusiva do ADMIN."/>
  if(loading)return <LoadingState/>
  const user=data?.profiles.find(p=>p.id===userId)
  if(!user)return <ErrorState message="Usuário não encontrado."/>
  const permissions=user.role==='ADMIN'?['Acesso completo ao programa','Gerenciamento de usuários e Squads','Aprovação e validação de savings']:user.role==='MANAGER'?['Consulta a todos os Squads','Dashboards e comparativos gerenciais','Sem alterações administrativas ou financeiras']:['Consulta e edição de ideias do próprio Squad','Registro de reuniões e ações do próprio Squad','Sem aprovação ou validação financeira']
  return <><Button variant="ghost" onClick={()=>navigate('/users')}><ArrowLeft size={15}/>Voltar para usuários</Button><PageHeader eyebrow="Gerenciamento de Usuários" title={user.name} description={user.username??'Usuário a definir'} actions={<Button disabled={activeProviderName==='supabase'} onClick={()=>setEditing(true)}><Pencil size={15}/>Editar usuário</Button>}/><div className="detail-columns"><Card><CardHeader title="Cadastro"/><div className="info-list">{[['Usuário',user.username??'A definir'],['E-mail',user.email||'Não informado'],['Departamento',user.department||'Não informado'],['Perfil',roleLabel(user)],['Função',user.programFunction??roleLabel(user)],['Squad',data?.squads.find(s=>s.id===user.squadId)?.name??'Todos'],['Status',user.active?'Ativo':'Inativo']].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></Card><Card><CardHeader title="Permissões do perfil"/>{permissions.map(p=><p key={p} className="my-3 text-sm">{p}</p>)}</Card></div><Card className="mt-4"><CardHeader title="Histórico do cadastro" subtitle="Criações e alterações registradas pelo administrador"/>{auditError?<p role="alert">{auditError}</p>:audit.length?audit.map(entry=><div className="border-b border-slate-100 py-3 text-sm" key={entry.id}><strong>{entry.action==='created'?'Cadastro criado':'Cadastro atualizado'}</strong><p>{new Date(entry.at).toLocaleString('pt-BR')} · {data?.profiles.find(p=>p.id===entry.actorId)?.name??entry.actorId}</p><p className="text-xs text-slate-500">{entry.after.role} · {entry.after.programFunction} · {entry.after.active?'Ativo':'Inativo'}</p></div>):<p className="text-sm text-slate-500">Nenhuma alteração registrada.</p>}</Card>{editing&&<UserEditor user={user} onClose={()=>setEditing(false)} onSaved={()=>{setEditing(false);void reload()}}/>}</>
}
