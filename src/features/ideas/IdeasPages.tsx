import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { DndContext, PointerSensor, closestCorners, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, ChevronLeft, ChevronRight, Columns3, Edit3, FilePlus2, Filter, GripVertical, MessageSquare, Paperclip, Save, Sparkles, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/States'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs } from '../../components/ui/Tabs'
import { Field, Input, SearchInput, Select, Textarea } from '../../components/forms/Fields'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useDebounce } from '../../hooks/useDebounce'
import { formatBRL, formatDate, cn } from '../../lib/utils/formatters'
import type { Idea, IdeaDraft, IdeaStatus, IdeaType } from '../../types/domain'

const statuses: IdeaStatus[] = ['Draft', 'Submitted', 'Under Analysis', 'Validation', 'LI4 Approved', 'LI5 Implemented', 'LI6 Rejected']
const types: IdeaType[] = ['Package', 'Parts', 'Process']
type IdeaStage = 'Todas' | 'Em andamento' | 'Validação' | 'Aprovadas' | 'Implementadas' | 'Rejeitadas'
const stages: Array<{ label: IdeaStage; statuses?: IdeaStatus[] }> = [
  { label: 'Todas' },
  { label: 'Em andamento', statuses: ['Draft', 'Submitted', 'Under Analysis'] },
  { label: 'Validação', statuses: ['Validation'] },
  { label: 'Aprovadas', statuses: ['LI4 Approved'] },
  { label: 'Implementadas', statuses: ['LI5 Implemented'] },
  { label: 'Rejeitadas', statuses: ['LI6 Rejected'] },
]

export function IdeasPage() {
  const { data, loading, error, reload } = useAppData()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<IdeaStage>('Todas')
  const [status, setStatus] = useState('Todos')
  const [type, setType] = useState('Todos')
  const [squad, setSquad] = useState('Todos')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(query)
  const filtered = useMemo(() => data?.ideas.filter((idea) => {
    const matchesText = `${idea.code} ${idea.mbiId ?? ''} ${idea.title} ${idea.owner}`.toLowerCase().includes(debounced.toLowerCase())
    const stageStatuses = stages.find((item) => item.label === stage)?.statuses
    return matchesText && (!stageStatuses || stageStatuses.includes(idea.status)) && (status === 'Todos' || idea.status === status) && (type === 'Todos' || idea.type === type) && (squad === 'Todos' || idea.squadId === squad)
  }) ?? [], [data, debounced, stage, status, type, squad])
  const pageSize = 10, pages = Math.max(Math.ceil(filtered.length / pageSize), 1)
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize)
  const columns: Column<Idea>[] = [
    { key: 'idea', header: 'Ideia', render: (idea) => <div><div className="table-primary">{idea.title}</div><div className="table-secondary">{idea.code} · {idea.mbiId ?? 'MBI pendente'}</div></div> },
    { key: 'status', header: 'Status', render: (idea) => <Badge dot>{idea.status}</Badge> },
    { key: 'type', header: 'Tipo', render: (idea) => <Badge tone="gray">{idea.type}</Badge> },
    { key: 'squad', header: 'Squad', render: (idea) => data?.squads.find((item) => item.id === idea.squadId)?.name },
    { key: 'owner', header: 'Responsável', render: (idea) => <div className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-sky-50 text-sky-700"><UserRound size={12}/></span><span className="max-w-36 truncate">{idea.owner}</span></div> },
    { key: 'saving', header: 'Saving esperado', className: 'text-right', render: (idea) => <strong>{formatBRL(idea.expectedSaving, true)}</strong> },
    { key: 'date', header: 'Implementação', className: 'nowrap', render: (idea) => formatDate(idea.plannedImplementation) },
  ]
  if (loading) return <LoadingState label="Carregando banco de ideias…"/>
  if (error || !data) return <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()}/>
  return <>
    <PageHeader eyebrow="Banco mestre" title="Monitoramento de ideias" description="Acompanhe responsáveis, estágio, prazos e resultado potencial de cada iniciativa." actions={<><Button variant="secondary" onClick={() => navigate('/ideas/pipeline')}><Columns3 size={15}/>Ver Kanban</Button><Button onClick={() => navigate('/ideas/new')}><FilePlus2 size={15}/>Nova ideia</Button></>}/>
    <div className="idea-stage-tabs" role="tablist" aria-label="Estágio das ideias">{stages.map((item) => { const count = item.statuses ? data.ideas.filter((idea) => item.statuses?.includes(idea.status)).length : data.ideas.length; return <button role="tab" aria-selected={stage === item.label} className={stage === item.label ? 'active' : ''} key={item.label} onClick={() => { setStage(item.label); setPage(1) }}><span>{item.label}</span><b>{count}</b></button> })}</div>
    <div className="stat-strip"><div><span>Total filtrado</span><strong>{filtered.length}</strong></div><div><span>Saving esperado</span><strong>{formatBRL(filtered.reduce((sum, idea) => sum + idea.expectedSaving, 0), true)}</strong></div><div><span>LI4 + LI5</span><strong>{filtered.filter((idea) => ['LI4 Approved','LI5 Implemented'].includes(idea.status)).length}</strong></div><div><span>MBI pendente</span><strong>{filtered.filter((idea) => !idea.mbiId).length}</strong></div></div>
    <Card className="ideas-table-card"><div className="toolbar ideas-toolbar"><SearchInput placeholder="Buscar código, título, MBI ou responsável…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }}/><Select aria-label="Status exato" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option>Todos</option>{statuses.map((item) => <option key={item}>{item}</option>)}</Select><Select aria-label="Tipo" value={type} onChange={(event) => { setType(event.target.value); setPage(1) }}><option>Todos</option>{types.map((item) => <option key={item}>{item}</option>)}</Select><Select aria-label="Squad" value={squad} onChange={(event) => { setSquad(event.target.value); setPage(1) }}><option>Todos</option>{data.squads.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select><Button variant="ghost" onClick={() => { setQuery(''); setStage('Todas'); setStatus('Todos'); setType('Todos'); setSquad('Todos'); setPage(1) }}><Filter size={14}/>Limpar</Button></div>
      <DataTable columns={columns} rows={rows} onRowClick={(idea) => navigate(`/ideas/${idea.id}`)} empty={<EmptyState title="Nenhuma ideia encontrada"/>}/>
      <div className="table-pagination"><span>Exibindo {rows.length} de {filtered.length} ideias</span><div><Button aria-label="Página anterior" size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={14}/></Button><strong>Página {page} de {pages}</strong><Button aria-label="Próxima página" size="sm" variant="secondary" disabled={page === pages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={14}/></Button></div></div>
    </Card>
  </>
}

export function IdeaDetailPage() {
  const { ideaId } = useParams()
  const { data, loading } = useAppData()
  const navigate = useNavigate()
  const [tab, setTab] = useState('overview')
  if (loading) return <LoadingState/>
  const idea = data?.ideas.find((item) => item.id === ideaId)
  if (!idea) return <ErrorState message="A ideia solicitada não existe ou não está disponível."/>
  const squad = data?.squads.find((item) => item.id === idea.squadId)
  const financial = <div className="stat-strip"><div><span>Expected Saving</span><strong>{formatBRL(idea.expectedSaving)}</strong></div><div><span>Approved Saving</span><strong>{formatBRL(idea.approvedSaving)}</strong></div><div><span>Forecast</span><strong>{formatBRL(idea.forecastSaving)}</strong></div><div><span>Actual Saving</span><strong>{formatBRL(idea.actualSaving)}</strong></div></div>
  const overview = <div className="info-list"><div><span>Squad</span><strong>{squad?.name}</strong></div><div><span>Responsável</span><strong>{idea.owner}</strong></div><div><span>Departamento</span><strong>{idea.department}</strong></div><div><span>Categoria / Tipo</span><strong>{idea.category} · {idea.type}</strong></div><div><span>Implementação planejada</span><strong>{formatDate(idea.plannedImplementation)}</strong></div><div><span>Validação</span><strong>{idea.validation}</strong></div><div><span>Prioridade</span><strong>{idea.priority}</strong></div><div><span>Risco</span><strong>{idea.risk}</strong></div></div>
  const timeline = <div className="timeline">{idea.history.map((item) => <article key={item.id}><strong>{item.status}</strong><p>{item.note}</p><small>{formatDate(item.date)} · {item.author}</small></article>)}</div>
  const placeholder = (title: string, description: string) => <div className="state-panel min-h-40"><Sparkles size={26}/><strong>{title}</strong><p>{description}</p></div>
  return <>
    <div className="mb-4 flex justify-between"><Button variant="ghost" onClick={() => navigate('/ideas')}><ArrowLeft size={15}/>Voltar para ideias</Button><Button onClick={() => navigate(`/ideas/${idea.id}/edit`)}><Edit3 size={15}/>Editar ideia</Button></div>
    <div className="detail-hero"><div className="detail-meta"><Badge>{idea.status}</Badge><Badge tone="gray">{idea.type}</Badge><span className="text-[10px] font-bold text-sky-700">{idea.code}</span>{idea.mbiId && <span className="text-[10px] text-slate-500">· {idea.mbiId}</span>}</div><h1>{idea.title}</h1><p>{idea.description}</p></div>
    {financial}
    <div className="detail-columns"><Card><Tabs active={tab} onChange={setTab} tabs={[
      { id:'overview', label:'Overview', content:overview }, { id:'financial', label:'Financial', content:<><p className="mb-4 text-[11px] text-slate-500">Visão consolidada do saving esperado, aprovado, forecast e realizado.</p>{financial}</> },
      { id:'validation', label:'Validation', content:<div className="info-list"><div><span>Método</span><strong>{idea.validation}</strong></div><div><span>Status</span><strong>{idea.status === 'Validation' ? 'Pendente' : 'Acompanhado'}</strong></div></div> },
      { id:'timeline', label:'Timeline', content:timeline }, { id:'comments', label:`Comments (${idea.comments})`, content:placeholder('Comentários da ideia','A estrutura está preparada para colaboração e menções.') },
      { id:'attachments', label:`Attachments (${idea.attachments})`, content:placeholder('Evidências e anexos','Documentos técnicos serão persistidos pelo provider configurado.') },
      { id:'history', label:'History', content:timeline },
    ]}/></Card><div className="space-y-4"><Card><CardHeader title="Governança"/><div className="info-list grid-cols-1"><div><span>Criador</span><strong>{idea.creator}</strong></div><div><span>Data de criação</span><strong>{formatDate(idea.createdAt)}</strong></div><div><span>Tags</span><strong>{idea.tags.join(' · ')}</strong></div></div></Card><Card><CardHeader title="Colaboração"/><div className="flex gap-3 text-[10px] text-slate-500"><span className="flex items-center gap-1"><MessageSquare size={13}/>{idea.comments} comentários</span><span className="flex items-center gap-1"><Paperclip size={13}/>{idea.attachments} anexos</span></div></Card></div></div>
  </>
}

function makeInitialDraft(idea?: Idea): IdeaDraft {
  return idea ? {
    mbiId: idea.mbiId, title: idea.title, description: idea.description, category: idea.category, type: idea.type, status: idea.status,
    squadId: idea.squadId, department: idea.department, owner: idea.owner, creator: idea.creator,
    expectedSaving: idea.expectedSaving, approvedSaving: idea.approvedSaving, forecastSaving: idea.forecastSaving, actualSaving: idea.actualSaving,
    createdAt: idea.createdAt, submittedAt: idea.submittedAt, plannedImplementation: idea.plannedImplementation, actualImplementation: idea.actualImplementation,
    validation: idea.validation, priority: idea.priority, risk: idea.risk, tags: idea.tags,
  } : { title:'', description:'', category:'Embalagem', type:'Package', status:'Draft', squadId:'squad-1', department:'Production Control', owner:'', creator:'Production Control Admin', expectedSaving:0, approvedSaving:0, forecastSaving:0, actualSaving:0, createdAt:new Date().toISOString().slice(0,10), plannedImplementation:'2026-12-15', validation:'Validação via SAP Containers', priority:'Média', risk:'Médio', tags:[] }
}

export function IdeaFormPage() {
  const { ideaId } = useParams()
  const { data, loading, createIdea, updateIdea } = useAppData()
  const navigate = useNavigate()
  const existing = data?.ideas.find((item) => item.id === ideaId)
  const [draft, setDraft] = useState<IdeaDraft>(() => makeInitialDraft(existing))
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (existing) setDraft(makeInitialDraft(existing)) }, [existing])
  if (loading) return <LoadingState/>
  if (ideaId && !existing) return <ErrorState message="Ideia não encontrada."/>
  const set = <K extends keyof IdeaDraft>(key: K, value: IdeaDraft[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft.title.trim() || !draft.owner.trim()) { toast.error('Preencha título e responsável.'); return }
    setSaving(true)
    try { const result = existing ? await updateIdea(existing.id, draft) : await createIdea(draft); navigate(`/ideas/${result.id}`) }
    finally { setSaving(false) }
  }
  return <>
    <PageHeader eyebrow={existing ? existing.code : 'Novo registro'} title={existing ? 'Editar ideia' : 'Nova ideia'} description="Estruture a oportunidade uma única vez para acompanhar MBI, validação, saving e implementação." actions={<Button variant="ghost" onClick={() => navigate(-1)}><ArrowLeft size={15}/>Cancelar</Button>}/>
    <form onSubmit={(event) => void submit(event)}><Card className="mb-4"><div className="form-section"><h3>Identificação e escopo</h3><div className="form-grid"><Field label="Título da ideia" required><Input value={draft.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Otimização de embalagem Latch Tailgate"/></Field><Field label="MBI ID"><Input value={draft.mbiId ?? ''} onChange={(e) => set('mbiId', e.target.value || undefined)} placeholder="Será preenchido após o cadastro"/></Field><Field label="Descrição" required><Textarea value={draft.description} onChange={(e) => set('description', e.target.value)} placeholder="Descreva a situação, proposta e benefício…"/></Field><div className="grid grid-cols-2 gap-3"><Field label="Tipo"><Select value={draft.type} onChange={(e) => { const value = e.target.value as IdeaType; set('type', value); set('validation', value === 'Package' ? 'Validação via SAP Containers' : value === 'Parts' ? 'Validação via EO Approval' : 'Validação técnica específica') }}>{types.map((item) => <option key={item}>{item}</option>)}</Select></Field><Field label="Categoria"><Select value={draft.category} onChange={(e) => set('category', e.target.value)}><option>Embalagem</option><option>Logística</option><option>Material</option><option>Processo</option></Select></Field></div></div></div>
      <div className="form-section"><h3>Responsabilidade e fluxo</h3><div className="form-grid"><Field label="Squad"><Select value={draft.squadId} onChange={(e) => set('squadId', e.target.value)}>{data?.squads.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field><Field label="Responsável" required><Input value={draft.owner} onChange={(e) => set('owner', e.target.value)} placeholder="Nome do responsável técnico"/></Field><Field label="Status"><Select value={draft.status} onChange={(e) => set('status', e.target.value as IdeaStatus)}>{statuses.map((item) => <option key={item}>{item}</option>)}</Select></Field><Field label="Implementação planejada"><Input type="date" value={draft.plannedImplementation} onChange={(e) => set('plannedImplementation', e.target.value)}/></Field><Field label="Prioridade"><Select value={draft.priority} onChange={(e) => set('priority', e.target.value as IdeaDraft['priority'])}><option>Baixa</option><option>Média</option><option>Alta</option><option>Crítica</option></Select></Field><Field label="Risco"><Select value={draft.risk} onChange={(e) => set('risk', e.target.value as IdeaDraft['risk'])}><option>Baixo</option><option>Médio</option><option>Alto</option></Select></Field></div></div>
      <div className="form-section"><h3>Saving e validação</h3><div className="form-grid"><Field label="Expected Saving (R$)"><Input type="number" min="0" value={draft.expectedSaving} onChange={(e) => set('expectedSaving', Number(e.target.value))}/></Field><Field label="Approved Saving (R$)"><Input type="number" min="0" value={draft.approvedSaving} onChange={(e) => set('approvedSaving', Number(e.target.value))}/></Field><Field label="Forecast Saving (R$)"><Input type="number" min="0" value={draft.forecastSaving} onChange={(e) => set('forecastSaving', Number(e.target.value))}/></Field><Field label="Actual Saving (R$)"><Input type="number" min="0" value={draft.actualSaving} onChange={(e) => set('actualSaving', Number(e.target.value))}/></Field><Field label="Método de validação"><Input value={draft.validation} onChange={(e) => set('validation', e.target.value)}/></Field><Field label="Tags"><Input value={draft.tags.join(', ')} onChange={(e) => set('tags', e.target.value.split(',').map((value) => value.trim()).filter(Boolean))} placeholder="SU2B, Logística, Container"/></Field></div></div>
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => navigate(-1)}>Cancelar</Button><Button type="submit" disabled={saving}><Save size={15}/>{saving ? 'Salvando…' : 'Salvar ideia'}</Button></div></Card></form>
  </>
}

function KanbanItem({ idea }: { idea: Idea }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: idea.id })
  const style: CSSProperties = { transform: CSS.Translate.toString(transform) }
  return <div ref={setNodeRef} style={style} {...listeners} {...attributes} className={cn('kanban-card', isDragging && 'dragging')}><small>{idea.code}</small><strong>{idea.title}</strong><div className="kanban-footer"><span>{idea.owner.split(' ').slice(0,2).join(' ')}</span><span>{formatBRL(idea.expectedSaving,true)}</span><GripVertical size={12}/></div></div>
}
function KanbanColumn({ status, ideas }: { status: IdeaStatus; ideas: Idea[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return <div ref={setNodeRef} className={cn('kanban-column', isOver && 'over')}><div className="kanban-title"><span>{status}</span><b>{ideas.length}</b></div>{ideas.map((idea) => <KanbanItem key={idea.id} idea={idea}/>)}</div>
}

export function IdeasPipelinePage() {
  const { data, loading, updateIdea } = useAppData()
  const navigate = useNavigate()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  if (loading) return <LoadingState/>
  if (!data) return <ErrorState message="Dados do pipeline indisponíveis."/>
  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over) return
    const idea = data.ideas.find((item) => item.id === active.id)
    const target = statuses.find((item) => item === over.id)
    if (!idea || !target || target === idea.status) return
    const from = statuses.indexOf(idea.status), to = statuses.indexOf(target)
    const valid = target === 'LI6 Rejected' || Math.abs(to - from) <= 1
    if (!valid) { toast.error('Transição inválida. Avance uma etapa por vez.'); return }
    await updateIdea(idea.id, { status: target, history: [...idea.history, { id: crypto.randomUUID(), status: target, date: new Date().toISOString().slice(0,10), author:'Production Control Admin', note:`Movida no pipeline para ${target}.` }] })
  }
  return <><PageHeader eyebrow="Fluxo operacional" title="Pipeline de ideias" description="Arraste os cards entre etapas. O modo demo aceita avanços sequenciais ou rejeição controlada." actions={<Button variant="secondary" onClick={() => navigate('/ideas')}><ArrowLeft size={15}/>Voltar à tabela</Button>}/><DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={(event) => void onDragEnd(event)}><div className="kanban">{statuses.map((status) => <KanbanColumn key={status} status={status} ideas={data.ideas.filter((idea) => idea.status === status)}/>)}</div></DndContext></>
}
