import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Edit3, FilePlus2, Filter, ImageIcon, MessageSquare, Paperclip, Save, Sparkles, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { useAuth } from '../../app/providers/AuthProvider'
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/States'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs } from '../../components/ui/Tabs'
import { Field, Input, SearchInput, Select, Textarea } from '../../components/forms/Fields'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useDebounce } from '../../hooks/useDebounce'
import { hasPermission } from '../../lib/permissions'
import { buildMbiId, parseMbiId } from '../../lib/mbi'
import { formatBRL, formatDate } from '../../lib/utils/formatters'
import type { Idea, IdeaDraft, IdeaEvidence, IdeaEvidenceChanges, IdeaStatus, IdeaType } from '../../types/domain'
import { IdeaPhotoUpload } from './IdeaPhotoUpload'

const statuses: IdeaStatus[] = ['Draft', 'Submitted', 'Under Analysis', 'Validation', 'LI4 Approved', 'LI5 Implemented', 'LI6 Rejected']
const types: IdeaType[] = ['Package', 'Parts', 'Process']
const mbiMonths = Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2026, index, 1)) }))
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
    const matchesText = `${idea.mbiId ?? ''} ${idea.title} ${idea.owner}`.toLowerCase().includes(debounced.toLowerCase())
    const stageStatuses = stages.find((item) => item.label === stage)?.statuses
    return matchesText && (!stageStatuses || stageStatuses.includes(idea.status)) && (status === 'Todos' || idea.status === status) && (type === 'Todos' || idea.type === type) && (squad === 'Todos' || idea.squadId === squad)
  }) ?? [], [data, debounced, stage, status, type, squad])
  const pageSize = 10, pages = Math.max(Math.ceil(filtered.length / pageSize), 1)
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize)
  const columns: Column<Idea>[] = [
    { key: 'idea', header: 'Ideia', render: (idea) => <div><div className="table-primary">{idea.title}</div><div className="table-secondary">{idea.mbiId ?? 'MBI pendente'}</div></div> },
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
    <PageHeader eyebrow="Banco mestre" title="Monitoramento de ideias" description="Acompanhe responsáveis, estágio, prazos e resultado potencial de cada iniciativa." actions={<Button onClick={() => navigate('/ideas/new')}><FilePlus2 size={15}/>Nova ideia</Button>}/>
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
  const { data, loading, getIdeaEvidence } = useAppData()
  const navigate = useNavigate()
  const [tab, setTab] = useState('overview')
  const [evidence, setEvidence] = useState<IdeaEvidence>({})
  const [evidenceLoading, setEvidenceLoading] = useState(true)
  useEffect(() => {
    if (!ideaId) return
    let active = true
    setEvidenceLoading(true)
    void getIdeaEvidence(ideaId).then((value) => { if (active) setEvidence(value) }).catch(() => { if (active) setEvidence({}) }).finally(() => { if (active) setEvidenceLoading(false) })
    return () => { active = false }
  }, [ideaId, getIdeaEvidence])
  useEffect(() => () => { Object.values(evidence).forEach((item) => { if (item?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl) }) }, [evidence])
  if (loading) return <LoadingState/>
  const idea = data?.ideas.find((item) => item.id === ideaId)
  if (!idea) return <ErrorState message="A ideia solicitada não existe ou não está disponível."/>
  const squad = data?.squads.find((item) => item.id === idea.squadId)
  const savingVariance = idea.actualSaving - idea.expectedSaving
  const savingAchievement = idea.expectedSaving > 0 ? idea.actualSaving / idea.expectedSaving * 100 : 0
  const financial = <div className="stat-strip"><div><span>Saving anual estimado</span><strong>{formatBRL(idea.expectedSaving)}</strong></div><div><span>Saving real</span><strong>{formatBRL(idea.actualSaving)}</strong></div><div><span>Diferença</span><strong>{formatBRL(savingVariance)}</strong></div><div><span>Atingimento</span><strong>{savingAchievement.toFixed(1)}%</strong></div></div>
  const overview = <div className="info-list"><div><span>Squad</span><strong>{squad?.name}</strong></div><div><span>Responsável</span><strong>{idea.owner}</strong></div><div><span>Departamento</span><strong>{idea.department}</strong></div><div><span>Categoria / Tipo</span><strong>{idea.category} · {idea.type}</strong></div><div><span>Saving anual estimado</span><strong>{formatBRL(idea.expectedSaving)}</strong></div><div><span>Saving real</span><strong>{formatBRL(idea.actualSaving)}</strong></div></div>
  const history = <div className="timeline">{idea.history.map((item) => <article key={item.id}><strong>{item.status}</strong><p>{item.note}</p><small>{formatDate(item.date)} · {item.author}</small></article>)}</div>
  const placeholder = (title: string, description: string) => <div className="state-panel min-h-40"><Sparkles size={26}/><strong>{title}</strong><p>{description}</p></div>
  const evidenceContent = evidenceLoading ? <LoadingState label="Carregando evidências…"/> : evidence.before || evidence.after ? <div className="idea-evidence-gallery">{(['before','after'] as const).map((kind) => { const photo=evidence[kind];return <article key={kind}><div className="idea-evidence-title"><span>{kind === 'before' ? 'Antes' : 'Depois'}</span>{photo && <small>{photo.fileName}</small>}</div>{photo?.previewUrl ? <img src={photo.previewUrl} alt={`Evidência ${kind === 'before' ? 'antes' : 'depois'} da ideia`}/> : <div className="idea-evidence-missing"><ImageIcon size={28}/><span>Foto ainda não adicionada</span></div>}</article> })}</div> : placeholder('Antes e depois','Nenhuma evidência fotográfica foi adicionada a esta ideia.')
  const evidenceCount = Number(Boolean(evidence.before)) + Number(Boolean(evidence.after))
  return <>
    <div className="mb-4 flex justify-between"><Button variant="ghost" onClick={() => navigate('/ideas')}><ArrowLeft size={15}/>Voltar para ideias</Button><Button onClick={() => navigate(`/ideas/${idea.id}/edit`)}><Edit3 size={15}/>Editar ideia</Button></div>
    <div className="detail-hero"><div className="detail-meta"><Badge>{idea.status}</Badge><Badge tone="gray">{idea.type}</Badge><span className={`text-[10px] font-bold ${idea.mbiId ? 'text-sky-700' : 'text-amber-700'}`}>{idea.mbiId ?? 'MBI pendente'}</span></div><h1>{idea.title}</h1><p>{idea.description}</p></div>
    {financial}
    <div className="detail-columns"><Card><Tabs active={tab} onChange={setTab} tabs={[
      { id:'overview', label:'Overview', content:overview }, { id:'financial', label:'Saving', content:<><p className="mb-4 text-[11px] text-slate-500">Comparação entre o saving anual planejado e o resultado real informado pelo manager.</p>{financial}</> },
      { id:'validation', label:'Validation', content:<div className="info-list"><div><span>Método</span><strong>{idea.validation}</strong></div><div><span>Status</span><strong>{idea.status === 'Validation' ? 'Pendente' : 'Acompanhado'}</strong></div></div> },
      { id:'comments', label:`Comments (${idea.comments})`, content:placeholder('Comentários da ideia','A estrutura está preparada para colaboração e menções.') },
      { id:'attachments', label:`Evidências (${evidenceCount})`, content:evidenceContent },
      { id:'history', label:'History', content:history },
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
  const { data, loading, createIdea, updateIdea, getIdeaEvidence, saveIdeaEvidence } = useAppData()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const existing = data?.ideas.find((item) => item.id === ideaId)
  const initialMbi = parseMbiId(existing?.mbiId)
  const [draft, setDraft] = useState<IdeaDraft>(() => makeInitialDraft(existing))
  const [linkMbi, setLinkMbi] = useState(Boolean(existing?.mbiId))
  const [mbiMonth, setMbiMonth] = useState(initialMbi ? String(initialMbi.month) : '')
  const [mbiYear, setMbiYear] = useState(initialMbi ? String(initialMbi.year) : String(new Date().getFullYear()))
  const [mbiNumber, setMbiNumber] = useState(initialMbi ? String(initialMbi.number) : '')
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [evidenceLoading, setEvidenceLoading] = useState(Boolean(ideaId))
  const [currentEvidence, setCurrentEvidence] = useState<IdeaEvidence>({})
  const [evidenceChanges, setEvidenceChanges] = useState<IdeaEvidenceChanges>({})
  useEffect(() => {
    if (!existing) return
    const parts = parseMbiId(existing.mbiId)
    setDraft(makeInitialDraft(existing)); setLinkMbi(Boolean(existing.mbiId))
    setMbiMonth(parts ? String(parts.month) : ''); setMbiYear(parts ? String(parts.year) : String(new Date().getFullYear())); setMbiNumber(parts ? String(parts.number) : '')
  }, [existing])
  useEffect(() => {
    if (!data?.squads.length || data.squads.some((item) => item.id === draft.squadId)) return
    const preferredSquad = data.squads.find((item) => item.id === profile?.squadId) ?? data.squads[0]
    setDraft((current) => ({ ...current, squadId: preferredSquad.id }))
  }, [data?.squads, draft.squadId, profile?.squadId])
  useEffect(() => {
    if (!existing) { setEvidenceLoading(false); return }
    let active = true
    setEvidenceLoading(true)
    void getIdeaEvidence(existing.id).then((value) => { if (active) setCurrentEvidence(value) }).catch(() => { if (active) toast.error('Não foi possível carregar as evidências da ideia.') }).finally(() => { if (active) setEvidenceLoading(false) })
    return () => { active = false }
  }, [existing, getIdeaEvidence])
  useEffect(() => () => { Object.values(currentEvidence).forEach((item) => { if (item?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl) }) }, [currentEvidence])
  if (loading) return <LoadingState/>
  if (ideaId && !existing) return <ErrorState message="Ideia não encontrada."/>
  const set = <K extends keyof IdeaDraft>(key: K, value: IdeaDraft[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const canEditActualSaving = Boolean(existing && profile && hasPermission(profile.role, 'canEditSavings'))
  const legacyMbi = Boolean(linkMbi && draft.mbiId && !parseMbiId(draft.mbiId))
  const currentYear = new Date().getFullYear()
  const mbiYears = Array.from(new Set([...Array.from({ length: 11 }, (_, index) => currentYear - 5 + index), ...(parseMbiId(existing?.mbiId) ? [parseMbiId(existing?.mbiId)!.year] : [])])).sort((a, b) => a - b)
  const updateMbi = (month: string, year: string, number: string) => {
    setMbiMonth(month); setMbiYear(year); setMbiNumber(number)
    set('mbiId', buildMbiId(Number(month), Number(year), Number(number)))
  }
  const steps = ['Oportunidade', 'Responsabilidade', 'Saving anual', 'Evidências e revisão']
  const validateStep = (target: number) => {
    if (target === 0 && (!draft.title.trim() || !draft.description.trim())) { toast.error('Preencha o título e a descrição da ideia.'); return false }
    if (target === 0 && linkMbi && !legacyMbi && !buildMbiId(Number(mbiMonth), Number(mbiYear), Number(mbiNumber))) { toast.error('Preencha mês, ano e número do MBI. O número deve estar entre 1 e 9999.'); return false }
    if (target === 0 && draft.mbiId && data?.ideas.some((idea) => idea.id !== existing?.id && idea.mbiId === draft.mbiId)) { toast.error('Este MBI já está vinculado a outra ideia.'); return false }
    if (target === 1 && (!draft.owner.trim() || !draft.squadId)) { toast.error('Preencha o squad e o responsável.'); return false }
    return true
  }
  const next = () => { if (validateStep(step)) setStep((current) => Math.min(current + 1, steps.length - 1)) }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (step < steps.length - 1) { next(); return }
    if (![0,1,2].every(validateStep)) return
    setSaving(true)
    try {
      const result = existing ? await updateIdea(existing.id, draft) : await createIdea(draft)
      try {
        const changes = existing ? evidenceChanges : { before: evidenceChanges.before }
        if (Object.values(changes).some((value) => value !== undefined)) await saveIdeaEvidence(result.id, changes)
      } catch (reason) {
        toast.error(reason instanceof Error ? `A ideia foi salva, mas a foto falhou: ${reason.message}` : 'A ideia foi salva, mas não foi possível enviar a foto.')
        navigate(`/ideas/${result.id}/edit`, { replace: true })
        return
      }
      navigate(`/ideas/${result.id}`)
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : 'Não foi possível salvar a ideia.') }
    finally { setSaving(false) }
  }
  return <>
    <PageHeader eyebrow={existing ? (existing.mbiId ?? 'MBI pendente') : 'Novo registro'} title={existing ? 'Editar ideia' : 'Nova ideia'} description="Cadastre a oportunidade em etapas e documente visualmente o antes e o depois." actions={<Button variant="ghost" onClick={() => navigate(-1)}><ArrowLeft size={15}/>Cancelar</Button>}/>
    <nav className="idea-wizard-steps" aria-label="Etapas do cadastro">{steps.map((label,index)=><button key={label} type="button" className={index===step?'active':index<step?'complete':''} aria-current={index===step?'step':undefined} disabled={index>step} onClick={()=>setStep(index)}><span>{index<step?<Check size={14}/>:index+1}</span><strong>{label}</strong></button>)}</nav>
    <form onSubmit={(event) => void submit(event)}><Card className="idea-wizard-card">
      {step===0&&<div className="form-section"><div className="wizard-section-heading"><span>Etapa 1 de 4</span><h3>Identificação e escopo</h3><p>Explique claramente a oportunidade e vincule um MBI já criado no sistema externo.</p></div><div className="form-grid"><Field label="Título da ideia" required><Input value={draft.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Otimização de embalagem Latch Tailgate"/></Field><Field label="Categoria"><Select value={draft.category} onChange={(e) => set('category', e.target.value)}><option>Embalagem</option><option>Logística</option><option>Material</option><option>Processo</option></Select></Field><div className="span-2"><Field label="Descrição" required><Textarea value={draft.description} onChange={(e) => set('description', e.target.value)} placeholder="Descreva a situação, proposta e benefício…"/></Field></div><Field label="Tipo"><Select value={draft.type} onChange={(e) => { const value = e.target.value as IdeaType; set('type', value); set('validation', value === 'Package' ? 'Validação via SAP Containers' : value === 'Parts' ? 'Validação via EO Approval' : 'Validação técnica específica') }}>{types.map((item) => <option key={item}>{item}</option>)}</Select></Field><div className="span-2 rounded-xl border border-slate-200 bg-slate-50 p-4"><label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={linkMbi} onChange={(event)=>{const checked=event.target.checked;setLinkMbi(checked);if(!checked)set('mbiId',undefined)}}/>Vincular MBI existente</label>{!linkMbi?<p className="mt-2 text-[10px] font-semibold text-amber-700">MBI pendente — vincule assim que possível.</p>:legacyMbi?<div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-800"><strong>MBI legado: {draft.mbiId}</strong><p className="mt-1">Este valor não segue o padrão atual. Você pode manter o vínculo ou corrigi-lo agora.</p><Button className="mt-2" type="button" size="sm" variant="secondary" onClick={()=>{set('mbiId',undefined);setMbiMonth('');setMbiYear(String(currentYear));setMbiNumber('')}}>Corrigir vínculo</Button></div>:<><div className="mt-3 grid gap-3 md:grid-cols-3"><Field label="Mês do MBI" required><Select value={mbiMonth} onChange={(event)=>updateMbi(event.target.value,mbiYear,mbiNumber)}><option value="">Selecione</option>{mbiMonths.map((month)=><option key={month.value} value={month.value}>{month.value} — {month.label}</option>)}</Select></Field><Field label="Ano do MBI" required><Select value={mbiYear} onChange={(event)=>updateMbi(mbiMonth,event.target.value,mbiNumber)}>{mbiYears.map((year)=><option key={year} value={year}>{year}</option>)}</Select></Field><Field label="Número do MBI" required><Input type="number" min="1" max="9999" step="1" value={mbiNumber} onChange={(event)=>updateMbi(mbiMonth,mbiYear,event.target.value)} placeholder="Ex.: 73"/></Field></div><div className="mt-3 rounded-lg bg-white p-3 text-[10px] text-slate-500"><span className="block font-semibold uppercase tracking-wide">Prévia do identificador</span><strong className="mt-1 block text-sm text-sky-800">{buildMbiId(Number(mbiMonth),Number(mbiYear),Number(mbiNumber))??'MBI-mês-ano-0000'}</strong></div></>}</div></div></div>}
      {step===1&&<div className="form-section"><div className="wizard-section-heading"><span>Etapa 2 de 4</span><h3>Responsabilidade</h3><p>Defina o squad e quem conduzirá a ideia.</p></div><div className="form-grid"><Field label="Squad" required><Select value={draft.squadId} onChange={(e) => set('squadId', e.target.value)}>{data?.squads.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field><Field label="Responsável" required><Input value={draft.owner} onChange={(e) => set('owner', e.target.value)} placeholder="Nome do responsável técnico"/></Field></div></div>}
      {step===2&&<div className="form-section"><div className="wizard-section-heading"><span>Etapa 3 de 4</span><h3>Saving anual</h3><p>{canEditActualSaving?'Compare a estimativa anual com o resultado real já apurado.':'Informe a economia anual estimada para esta ideia.'}</p></div><div className="form-grid"><Field label="Saving anual estimado (R$)"><Input type="number" min="0" value={draft.expectedSaving} onChange={(e) => set('expectedSaving', Number(e.target.value))}/></Field>{canEditActualSaving&&<Field label="Saving real (R$)"><Input type="number" min="0" value={draft.actualSaving} onChange={(e) => set('actualSaving', Number(e.target.value))}/></Field>}</div>{existing&&!canEditActualSaving&&<p className="saving-manager-note">O Saving real é informado posteriormente por um manager.</p>}</div>}
      {step===3&&<div className="form-section"><div className="wizard-section-heading"><span>Etapa 4 de 4</span><h3>Evidências e revisão</h3><p>As fotos são opcionais. Você poderá completar o “Depois” ao editar a ideia.</p></div>{evidenceLoading?<LoadingState label="Carregando evidências…"/>:<div className="idea-photo-grid"><IdeaPhotoUpload label="Antes" description="Situação atual ou problema identificado" current={currentEvidence.before} value={evidenceChanges.before} onChange={(value)=>setEvidenceChanges((current)=>({...current,before:value}))}/><IdeaPhotoUpload label="Depois" description="Resultado após a implementação" current={currentEvidence.after} value={evidenceChanges.after} disabled={!existing} onChange={(value)=>setEvidenceChanges((current)=>({...current,after:value}))}/></div>}<div className="idea-review"><div><span>Ideia</span><strong>{draft.title}</strong><small>{draft.category} · {draft.type}</small></div><div><span>MBI</span><strong className={draft.mbiId?'':'text-amber-700'}>{draft.mbiId??'MBI pendente'}</strong><small>{draft.mbiId?'Vínculo externo':'Vincule assim que possível'}</small></div><div><span>Responsável</span><strong>{draft.owner}</strong><small>{data?.squads.find((item)=>item.id===draft.squadId)?.name}</small></div><div><span>Saving anual estimado</span><strong>{formatBRL(draft.expectedSaving)}</strong><small>Estimativa anual</small></div></div></div>}
      <div className="idea-wizard-actions"><Button type="button" variant="secondary" onClick={()=>step===0?navigate(-1):setStep((current)=>current-1)}>{step===0?'Cancelar':'Voltar'}</Button>{step<steps.length-1?<Button type="button" onClick={next}>Continuar<ChevronRight size={15}/></Button>:<Button type="submit" disabled={saving}><Save size={15}/>{saving?'Salvando…':existing?'Salvar alterações':'Criar ideia'}</Button>}</div>
    </Card></form>
  </>
}
