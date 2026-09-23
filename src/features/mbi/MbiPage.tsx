import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ChevronRight, ClipboardCheck, Clock3, ExternalLink, FileText, Filter, Languages } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { LoadingState, ErrorState, EmptyState } from '../../components/feedback/States'
import { PageHeader } from '../../components/ui/PageHeader'
import { KPICard } from '../../components/ui/KPICard'
import { Card, CardHeader } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { SearchInput, Select } from '../../components/forms/Fields'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { Modal } from '../../components/ui/Modal'
import { formatDate } from '../../lib/utils/formatters'
import type { MbiTracking } from '../../types/domain'

export default function MbiPage() {
  const { data, loading } = useAppData()
  const location = useLocation(), navigate = useNavigate()
  const pendingOnly = location.pathname.endsWith('/pending')
  const [query,setQuery]=useState(''), [status,setStatus]=useState('Todos'), [selected,setSelected]=useState<MbiTracking|null>(null)
  const records=useMemo(()=>data?.mbi.filter((row)=>{
    const idea=data.ideas.find((item)=>item.id===row.ideaId)
    return (!pendingOnly||!['Registered','Validated'].includes(row.status))&&(status==='Todos'||row.status===status)&&`${idea?.mbiId??''} ${idea?.title} ${row.owner}`.toLowerCase().includes(query.toLowerCase())
  })??[],[data,pendingOnly,status,query])
  if(loading)return <LoadingState label="Carregando acompanhamento MBI…"/>
  if(!data)return <ErrorState message="Dados MBI indisponíveis."/>
  const counts=(name:string)=>data.mbi.filter((row)=>row.status===name).length
  const columns:Column<MbiTracking>[]=[
    {key:'idea',header:'Ideia',render:(row)=>{const idea=data.ideas.find((item)=>item.id===row.ideaId);return <div><div className="table-primary">{idea?.title}</div><div className="table-secondary">{idea?.mbiId??'MBI pendente'}</div></div>}},
    {key:'status',header:'Status MBI',render:(row)=><Badge dot>{row.status}</Badge>},{key:'owner',header:'Responsável',render:(row)=>row.owner},{key:'planned',header:'Data planejada',render:(row)=>formatDate(row.plannedDate)},{key:'sla',header:'SLA',render:(row)=><span className={row.slaDays>9?'font-bold text-red-600':''}>{row.slaDays} dias</span>},{key:'pending',header:'Pendência',render:(row)=><span className="block max-w-48 truncate">{row.pending}</span>},{key:'open',header:'',render:()=><ChevronRight size={14}/>}]
  return <><PageHeader eyebrow="Cadastro corporativo" title={pendingOnly?'Pendências do MBI':'Acompanhamento MBI'} description="Controle interno do registro das ideias no MBI, sem integração direta nesta versão." actions={<><Button variant="secondary" onClick={()=>navigate(pendingOnly?'/mbi':'/mbi/pending')}><Filter size={14}/>{pendingOnly?'Ver todos':'Somente pendências'}</Button><Button onClick={()=>navigate('/ideas/new')}><FileText size={14}/>Preparar cadastro</Button></>}/>
    <div className="kpi-grid"><KPICard label="Total monitorado" value={String(data.mbi.length)} hint="ideias no fluxo" icon={ClipboardCheck}/><KPICard label="Pendentes" value={String(counts('Pending'))} hint="aguardando dados" icon={Clock3} tone="amber"/><KPICard label="Em progresso" value={String(counts('In Progress'))} hint="cadastro em curso" icon={Languages}/><KPICard label="Validados" value={String(counts('Validated'))} hint="cadastro concluído" icon={CheckCircle2} tone="green"/><KPICard label="Issues" value={String(counts('Issue'))} hint="exigem intervenção" icon={AlertTriangle} tone="red"/></div>
    <Card><div className="toolbar"><SearchInput value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Buscar ideia ou responsável…"/><Select value={status} onChange={(e)=>setStatus(e.target.value)} className="max-w-44"><option>Todos</option>{['Not Started','Pending','In Progress','Registered','Validated','Issue'].map((item)=><option key={item}>{item}</option>)}</Select></div>{records.length?<DataTable columns={columns} rows={records} onRowClick={setSelected}/>:<EmptyState/>}</Card>
    <div className="dashboard-grid equal mt-4"><Card><CardHeader title="Campos essenciais do MBI" subtitle="Preparação rastreável antes do cadastro"/><div className="grid grid-cols-2 gap-2">{['Idea Title (EN)','Station / Activity','Part Number','Current Situation (EN)','Proposed Situation (EN)','Expected Result (EN)','Expected Return (R$)','Saving Calculation (EN)'].map((item)=><div className="flex items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-[10px] font-semibold text-slate-600" key={item}><CheckCircle2 size={13} className="text-sky-600"/>{item}</div>)}</div></Card><Card><CardHeader title="Regras de validação" subtitle="Critérios conhecidos por tipo de ideia"/><div className="space-y-3"><div className="rounded-xl border border-slate-100 p-3"><Badge tone="blue">Package</Badge><p className="mt-2 text-[10px] text-slate-500">Validação baseada nas informações de SAP Containers e ocupação logística.</p></div><div className="rounded-xl border border-slate-100 p-3"><Badge tone="purple">Parts</Badge><p className="mt-2 text-[10px] text-slate-500">Validação relacionada aos EO Approvals e evidências técnicas da peça.</p></div><div className="rounded-xl border border-slate-100 p-3"><Badge tone="gray">Process</Badge><p className="mt-2 text-[10px] text-slate-500">Fluxo extensível para critérios técnicos específicos do processo.</p></div></div></Card></div>
    <Modal open={Boolean(selected)} title="Detalhes do acompanhamento MBI" onClose={()=>setSelected(null)}>{selected&&(()=>{const idea=data.ideas.find((item)=>item.id===selected.ideaId);return <div><div className="mb-4 rounded-xl bg-slate-50 p-4"><span className="text-[9px] font-bold text-sky-700">{idea?.mbiId??'MBI pendente'}</span><h3 className="my-1 text-sm text-slate-700">{idea?.title}</h3><Badge>{selected.status}</Badge></div><div className="info-list"><div><span>Responsável</span><strong>{selected.owner}</strong></div><div><span>SLA</span><strong>{selected.slaDays} dias</strong></div><div><span>Data planejada</span><strong>{formatDate(selected.plannedDate)}</strong></div><div><span>Data cadastrada</span><strong>{selected.registeredAt?formatDate(selected.registeredAt):'Pendente'}</strong></div><div className="col-span-2"><span>Pendência</span><strong>{selected.pending}</strong></div></div><div className="mt-5 flex justify-end"><Button onClick={()=>navigate(`/ideas/${idea?.id}`)}>Abrir ideia<ExternalLink size={14}/></Button></div></div>})()}</Modal>
  </>
}
