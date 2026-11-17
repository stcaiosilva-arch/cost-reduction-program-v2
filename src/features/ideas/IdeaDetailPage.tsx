import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, CheckCircle2, ChevronRight, CircleDollarSign, Clock3, Edit3, Flag, FileSpreadsheet, ImageIcon, Layers3, Lightbulb, Link2, ListChecks, Maximize2, ShieldCheck, Sparkles, Target, TrendingUp, UserRound, Users, X } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { useAuth } from '../../app/providers/AuthProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { IDEA_STATUSES, IMPLEMENTED_IDEA_STATUS } from '../../lib/ideaStatus'
import { hasPermission } from '../../lib/permissions'
import { formatBRL, formatDate, formatPercent } from '../../lib/utils/formatters'
import type { ActionStatus, IdeaAttachment, IdeaEvidence, MbiStatus } from '../../types/domain'
import './idea-detail.css'

const PackageIdeaFiles=lazy(()=>import('../package-studio/PackageIdeaFiles').then(m=>({default:m.PackageIdeaFiles})))

const tabs = [
  { id: 'overview', label: 'Visão geral', icon: Layers3 },
  { id: 'saving', label: 'Saving', icon: CircleDollarSign },
  { id: 'actions', label: 'Acompanhamento', icon: ListChecks },
  { id: 'validation', label: 'Validação e MBI', icon: ShieldCheck },
  { id: 'evidence', label: 'Evidências', icon: ImageIcon },
  { id: 'history', label: 'Histórico', icon: Clock3 },
] as const
type TabId = typeof tabs[number]['id']
const stageLabels = ['Brainstorm', 'Registrada', 'Saving estimado', 'Aprovada', 'Implementada', 'Rejeitada']
const actionLabels: Record<ActionStatus, string> = { Open: 'Aberta', 'In Progress': 'Em andamento', Blocked: 'Bloqueada', Completed: 'Concluída', Cancelled: 'Cancelada' }
const mbiLabels: Record<MbiStatus, string> = { 'Not Started': 'Não iniciado', Pending: 'Pendente', 'In Progress': 'Em andamento', Registered: 'Registrado', Validated: 'Validado', Issue: 'Com pendência' }
const validDate = (value?: string) => Boolean(value && Number.isFinite(Date.parse(value)))
const dateLabel = (value?: string) => value && validDate(value) ? formatDate(value) : 'Não informada'
const releaseEvidence = (evidence: IdeaEvidence) => Object.values(evidence).forEach((photo) => { if (photo?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(photo.previewUrl) })

function EvidenceViewer({ photo, onClose }: { photo: IdeaAttachment; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const prior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    ref.current?.showModal()
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow; prior?.focus() }
  }, [])
  return <dialog className="id-photo-dialog" ref={ref} aria-label={`Evidência: ${photo.fileName}`} onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) ref.current?.close() }}><header><span>{photo.fileName}</span><button autoFocus aria-label="Fechar imagem" onClick={() => ref.current?.close()}><X size={21}/></button></header><img src={photo.previewUrl} alt={photo.kind === 'before' ? 'Situação antes da melhoria' : 'Resultado depois da melhoria'}/></dialog>
}

export function IdeaDetailPage() {
  const { ideaId } = useParams()
  const { data, loading, error, reload, getIdeaEvidence } = useAppData()
  const { profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const [retryEvidence, setRetryEvidence] = useState(0)
  const [evidenceState, setEvidenceState] = useState<{ id?: string; state: 'loading' | 'ready' | 'error'; data: IdeaEvidence }>({ state: 'loading', data: {} })
  const [zoomedPhoto, setZoomedPhoto] = useState<IdeaAttachment | null>(null)
  const [actionFilter, setActionFilter] = useState('all')
  const [comparisonBase, setComparisonBase] = useState<'expected' | 'approved'>('expected')
  const [newestFirst, setNewestFirst] = useState(true)
  const reducedMotion = useReducedMotion()
  const idea = data?.ideas.find((item) => item.id === ideaId)
  const availableIdeaId = idea?.id
  const tab: TabId = tabs.find((item) => item.id === params.get('tab'))?.id ?? 'overview'
  const selectTab = (id: TabId) => setParams((current) => { const next = new URLSearchParams(current); if (id === 'overview') next.delete('tab'); else next.set('tab', id); return next }, { preventScrollReset: true })

  useEffect(() => {
    if (!availableIdeaId) return
    let active = true
    let received: IdeaEvidence | undefined
    setEvidenceState({ id: availableIdeaId, state: 'loading', data: {} })
    void getIdeaEvidence(availableIdeaId).then((value) => {
      if (!active) { releaseEvidence(value); return }
      received = value
      setEvidenceState({ id: availableIdeaId, state: 'ready', data: value })
    }).catch(() => { if (active) setEvidenceState({ id: availableIdeaId, state: 'error', data: {} }) })
    return () => { active = false; if (received) releaseEvidence(received) }
  }, [availableIdeaId, getIdeaEvidence, retryEvidence])
  useEffect(() => { setZoomedPhoto(null); setActionFilter('all') }, [ideaId])

  if (loading) return <LoadingState label="Carregando a jornada da ideia…"/>
  if (error || !data) return <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()}/>
  if (!idea) return <ErrorState message="A ideia solicitada não existe ou não está disponível."/>
  const canEdit = Boolean(profile && hasPermission(profile.role, 'canEditIdea') && (hasPermission(profile.role,'canEditAllSquads') || profile.squadId===idea.squadId))
  const editPath = `/ideas/${encodeURIComponent(idea.id)}/edit`
  const squad = data.squads.find((item) => item.id === idea.squadId)
  const currentStage = IDEA_STATUSES.indexOf(idea.status)
  const evidenceReady = evidenceState.id === idea.id && evidenceState.state === 'ready'
  const evidenceError = evidenceState.id === idea.id && evidenceState.state === 'error'
  const evidence = evidenceReady ? evidenceState.data : {}
  const evidenceCount = Number(Boolean(evidence.before)) + Number(Boolean(evidence.after))
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const actions = data.actions.filter((action) => action.ideaId === idea.id)
  const openActions = actions.filter((action) => !['Completed', 'Cancelled'].includes(action.status))
  const overdue = openActions.filter((action) => validDate(action.dueDate) && action.dueDate.slice(0, 10) < todayKey)
  const blocked = openActions.filter((action) => action.status === 'Blocked')
  const completed = actions.filter((action) => action.status === 'Completed')
  const visibleActions = (actionFilter === 'open' ? openActions : actionFilter === 'overdue' ? overdue : actionFilter === 'completed' ? completed : actions).slice().sort((a, b) => (Date.parse(a.dueDate) || Infinity) - (Date.parse(b.dueDate) || Infinity))
  const mbiRecords = data.mbi.filter((item) => item.ideaId === idea.id)
  const history = [...idea.history].sort((a, b) => ((Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)) * (newestFirst ? 1 : -1))
  const latestHistory = [...idea.history].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))[0]
  const implementationOverdue = idea.status !== IMPLEMENTED_IDEA_STATUS && !idea.actualImplementation && validDate(idea.plannedImplementation) && idea.plannedImplementation.slice(0, 10) < todayKey
  const ratio = idea.expectedSaving > 0 ? idea.actualSaving / idea.expectedSaving * 100 : null
  const baseValue = comparisonBase === 'expected' ? idea.expectedSaving : idea.approvedSaving
  const baseLabel = comparisonBase === 'expected' ? 'estimado' : 'aprovado'
  const savings = [
    { label: 'Estimado', value: idea.expectedSaving, known: idea.expectedSavingKnown!==false, note: 'Potencial anual da oportunidade', color: '#a6b7b5' },
    { label: 'Aprovado', value: idea.approvedSaving, known: !idea.historical||idea.historical.annualSaving!==null||Boolean(idea.annualApproval), note: 'Valor aprovado registrado', color: '#7c9c8d' },
    { label: 'Forecast', value: idea.forecastSaving, note: 'Previsão de economia registrada', color: '#4d9381' },
    { label: 'Realizado', value: idea.actualSaving, note: 'Resultado real informado', color: '#196858' },
  ]
  const savingScale = Math.max(1, ...savings.map((item) => Math.abs(item.value)))
  const signals: { title: string; note: string; tab: TabId; tone: 'amber' | 'neutral' }[] = []
  if (blocked.length) signals.push({ title: `${blocked.length} ${blocked.length === 1 ? 'ação bloqueada' : 'ações bloqueadas'}`, note: 'Confira os impedimentos com os responsáveis.', tab: 'actions', tone: 'amber' })
  if (overdue.length) signals.push({ title: `${overdue.length} ${overdue.length === 1 ? 'ação com prazo vencido' : 'ações com prazo vencido'}`, note: 'Revise os prazos das atividades em aberto.', tab: 'actions', tone: 'amber' })
  if (implementationOverdue) signals.push({ title: 'Revisar a implementação', note: 'A data planejada passou e não há implementação registrada.', tab: 'overview', tone: 'amber' })
  if (!idea.mbiId) signals.push({ title: 'Vincular o MBI', note: 'A ideia ainda não possui um identificador vinculado.', tab: 'validation', tone: 'neutral' })
  if (idea.expectedSaving === 0) signals.push({ title: 'Revisar a estimativa de saving', note: idea.expectedSavingKnown===false?'A fonte não informa o potencial anual.':'O potencial anual está registrado como zero.', tab: 'saving', tone: 'neutral' })
  if (evidenceReady && !evidence.after && idea.status === IMPLEMENTED_IDEA_STATUS) signals.push({ title: 'Documentar o resultado', note: 'Adicione a evidência do depois para mostrar a melhoria.', tab: 'evidence', tone: 'neutral' })
  const editLink = (label: string) => canEdit ? <Link className="id-text-link" to={editPath}>{label}<ArrowUpRight size={14}/></Link> : null
  const empty = (title: string, note: string) => <div className="id-empty"><Layers3 size={28}/><h3>{title}</h3><p>{note}</p></div>
  const sectionHeading = (eyebrow: string, title: string, action?: React.ReactNode) => <div className="id-section-heading"><div><span className="id-eyebrow">{eyebrow}</span><h2>{title}</h2></div>{action}</div>
  const countForTab = (id: TabId) => id === 'actions' ? actions.length : id === 'history' ? history.length : id === 'evidence' && evidenceReady ? evidenceCount : undefined

  return <div className="idea-detail-studio">
    <div className="id-toolbar"><nav aria-label="Localização"><Link to="/ideas"><ArrowLeft size={14}/>Banco de ideias</Link><ChevronRight size={12}/><span>Detalhamento</span></nav><div>{idea.type==='Package'&&<Link className="id-lab-link" to={`/package-studio?ideaId=${idea.id}`}><FileSpreadsheet size={14}/>Package Studio</Link>}<Link className="id-lab-link" to="/ideas-lab"><Sparkles size={14}/>Explorar no Lab</Link>{canEdit && <Link className="id-primary" to={editPath}><Edit3 size={14}/>Editar ideia</Link>}</div></div>
    <header className="id-hero"><div className="id-hero-main"><div className="id-eyebrow"><Lightbulb size={15}/> UMA IDEIA EM MOVIMENTO</div><div className="id-hero-tags"><span className="id-current-status"><i/>{idea.status}</span><span>{idea.type}</span><span>{idea.category}</span></div><h1>{idea.title}</h1><div className="id-hero-meta"><span><UserRound size={14}/>{idea.owner || 'Responsável não informado'}</span><span><Users size={14}/>{squad?.name ?? 'Squad não informado'}</span><span><Link2 size={13}/>{idea.mbiId ?? 'MBI pendente'}</span></div></div><div className="id-hero-saving"><div><span>Saving anual estimado</span><TrendingUp size={19}/></div><strong title={idea.expectedSavingKnown===false?'Não informado':formatBRL(idea.expectedSaving)}>{idea.expectedSavingKnown===false?'Não informado':formatBRL(idea.expectedSaving, true)}</strong><span className="id-hero-exact">{idea.expectedSavingKnown===false?'Não informado':formatBRL(idea.expectedSaving)}</span><small>O potencial desta oportunidade</small><div className="id-hero-art" aria-hidden="true"><i/><i/><i/><i/><i/></div></div></header>
    <section className="id-summary" aria-label="Resumo da ideia"><article><span className="id-summary-icon"><CircleDollarSign size={20}/></span><div><span>Saving realizado</span><strong>{formatBRL(idea.actualSaving, true)}</strong><small>Resultado real informado</small></div></article><article><span className="id-summary-icon"><Target size={20}/></span><div><span>Realizado / estimado</span><strong>{ratio === null ? 'Sem base' : formatPercent(ratio)}</strong><small>{ratio === null ? 'Estimativa precisa ser maior que zero' : 'Comparação com o potencial anual'}</small></div></article><article><span className={`id-summary-icon ${overdue.length ? 'amber' : ''}`}><ListChecks size={20}/></span><div><span>Ações em aberto</span><strong>{openActions.length}<small> / {actions.length}</small></strong><small>{overdue.length ? `${overdue.length} com prazo vencido` : 'Atividades vinculadas a esta ideia'}</small></div></article><article><span className={`id-summary-icon ${implementationOverdue ? 'amber' : ''}`}><CalendarDays size={20}/></span><div><span>{idea.actualImplementation ? 'Implementação registrada' : 'Implementação planejada'}</span><strong className="id-summary-date">{dateLabel(idea.actualImplementation || idea.plannedImplementation)}</strong><small>{implementationOverdue ? 'Prazo a revisar com o responsável' : idea.actualImplementation ? 'Data real do cadastro' : 'Data informada no cadastro'}</small></div></article></section>

    <section className="id-journey" aria-label="Jornada da ideia"><div><span className="id-eyebrow">DA OPORTUNIDADE AO RESULTADO</span><p>Etapa atual <b>{currentStage >= 0 ? `LI${currentStage + 1}` : 'Não informada'}</b></p></div><ol>{IDEA_STATUSES.map((status, index) => <li key={status} className={idea.status === status ? 'current' : ''} aria-current={idea.status === status ? 'step' : undefined}><span>{idea.status === status ? <Check size={14}/> : index + 1}</span><div><b>LI{index + 1}</b><small>{stageLabels[index]}</small></div></li>)}</ol></section>
    <nav className="id-tabs" role="tablist" aria-label="Detalhes da ideia">{tabs.map(({ id, label, icon: Icon }, index) => <button key={id} role="tab" id={`id-tab-${id}`} aria-controls={`id-panel-${id}`} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => selectTab(id)} onKeyDown={(event) => {
      const target = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
      if (target >= 0) { event.preventDefault(); selectTab(tabs[target].id); document.getElementById(`id-tab-${tabs[target].id}`)?.focus() }
    }}><Icon size={16}/>{label}{countForTab(id) !== undefined && <b aria-hidden="true">{countForTab(id)}</b>}{tab === id && <motion.i layoutId="idea-detail-tab" transition={{ duration: reducedMotion ? 0 : .2 }}/>}</button>)}</nav>

    <div className="id-layout"><motion.section key={`${idea.id}-${tab}`} role="tabpanel" id={`id-panel-${tab}`} aria-labelledby={`id-tab-${tab}`} tabIndex={0} className="id-main-panel" initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .18 }}>
      {tab === 'overview' && <>
        {idea.historical&&<section className="id-card"><h3>Origem preservada</h3><p>Responsável original: {idea.historical.originalResponsible}. Responsável atual: {idea.owner}.</p><p>Squad informado na fonte: {idea.historical.originalSquads.join(' / ')||'Não informado'} · origem homologada: {idea.historical.originYear??'Pendente'}.</p><p>Aba {idea.historical.sheet} · linhas {idea.historical.rows.join(', ')} · ano da última mudança de status: {idea.historical.lastStatusUpdateYear??'Não informado'}.</p>{idea.historical.annualSaving===null&&<p>Saving anual da fonte não informado; não interpretar como zero.</p>}{idea.historical.successor&&<p>Sucessão registrada: {idea.historical.successor.reason}</p>}</section>}
        {idea.annualApproval&&<section className="id-card"><h3>Ideia repartida na aprovação de {idea.annualApproval.year}</h3><p>Origem: {data.squads.find(s=>s.id===idea.annualApproval?.originSquadId)?.name??idea.annualApproval.originSquadId}/2026 · aprovação: {dateLabel(idea.annualApproval.approvedAt)}.</p><p>Total aprovado: {formatBRL(idea.annualApproval.amount)}. A quantidade de pessoas em cada destino não altera a fração do squad.</p><ul>{idea.annualApproval.shares.map(s=><li key={s.squadId}>{data.squads.find(x=>x.id===s.squadId)?.name??s.squadId}: {formatBRL(s.amount)} · 1/{s.denominator}</li>)}</ul></section>}
        {idea.type==='Package'&&<Suspense fallback={<p>Carregando revisões de embalagem…</p>}><PackageIdeaFiles ideaId={idea.id}/></Suspense>}
        <section className="id-card">{sectionHeading('O QUE VAMOS TRANSFORMAR', 'Sobre a oportunidade', editLink('Refinar ideia'))}<p className="id-description">{idea.description || 'A descrição desta oportunidade ainda não foi preenchida.'}</p>{idea.tags.length > 0 && <div className="id-tags">{idea.tags.map((tag, index) => <span key={`${tag}-${index}`}>{tag}</span>)}</div>}<div className="id-facts"><div><span><Layers3 size={14}/>Departamento</span><strong>{idea.department || 'Não informado'}</strong></div><div><span><Flag size={14}/>Prioridade</span><strong>{idea.priority || 'Não informada'}</strong></div><div><span><ShieldCheck size={14}/>Risco informado</span><strong>{idea.risk || 'Não informado'}</strong></div><div><span><Link2 size={14}/>Método de validação</span><strong>{idea.validation || 'Não informado'}</strong></div></div></section>
        <section className="id-card">{sectionHeading('DO PLANEJAMENTO À ENTREGA', 'Marcos da ideia')}<div className="id-milestones">{[{ label: 'Criação', date: idea.createdAt, note: 'Origem da oportunidade' }, { label: 'Submissão', date: idea.submittedAt, note: 'Data registrada de envio' }, { label: 'Implementação planejada', date: idea.plannedImplementation, note: implementationOverdue ? 'Prazo a revisar' : 'Previsão do cadastro' }, { label: 'Implementação real', date: idea.actualImplementation, note: 'Execução registrada' }].map((item) => <div key={item.label}><i className={validDate(item.date) ? 'recorded' : ''}/><span>{item.label}</span><strong>{dateLabel(item.date)}</strong><small>{item.note}</small></div>)}</div></section>
        <section className="id-highlight"><span><Sparkles size={23}/></span><div><h3>{latestHistory ? 'A última movimentação registrada' : 'A jornada começa com este registro'}</h3><p>{latestHistory ? `${latestHistory.status} · ${dateLabel(latestHistory.date)} · ${latestHistory.author || 'Autor não informado'}` : 'Acompanhe os próximos registros de evolução na aba Histórico.'}</p>{latestHistory?.note && <small>{latestHistory.note}</small>}</div><button onClick={() => selectTab('history')} aria-label="Ver histórico da ideia"><ArrowUpRight size={19}/></button></section>
      </>}

      {tab === 'saving' && <>
        <section className="id-card">{sectionHeading('DO POTENCIAL AO RESULTADO', 'Entenda o saving desta ideia', editLink('Editar valores'))}<p className="id-subtitle">Quatro medidas diferentes da oportunidade. Os valores não devem ser somados.</p><div className="id-saving-grid">{savings.map((item) => <article key={item.label}><span><i style={{ background: item.color }}/>{item.label}</span><strong>{item.known===false?'Não informado':formatBRL(item.value)}</strong><small>{item.note}</small></article>)}</div><div className="id-saving-chart" aria-label="Comparação dos valores de saving">{savings.map((item) => {
          const width = Math.abs(item.value) / savingScale * 50
          return <div key={item.label}><span>{item.label}</span><div className="id-saving-track" aria-hidden="true"><i style={{ width: `${width}%`, left: `${item.value < 0 ? 50 - width : 50}%`, background: item.color }}/></div><strong>{item.known===false?'Não informado':formatBRL(item.value, true)}</strong></div>
        })}<div className="id-chart-axis"><span>Valores negativos</span><b>R$ 0</b><span>Valores positivos</span></div></div></section>
        <section className="id-card id-comparison">{sectionHeading('UMA BASE CLARA PARA COMPARAR', 'Realizado versus referência')}<label className="id-select-label">Base da comparação<select value={comparisonBase} onChange={(event) => setComparisonBase(event.target.value as 'expected' | 'approved')}><option value="expected">Saving estimado</option><option value="approved">Saving aprovado</option></select></label><div className="id-comparison-body"><div className="id-saving-ring" style={{ '--id-progress': `${baseValue > 0 ? Math.max(0, Math.min(100, idea.actualSaving / baseValue * 100)) : 0}%` } as CSSProperties}><div><strong>{baseValue > 0 ? formatPercent(idea.actualSaving / baseValue * 100) : '—'}</strong><span>realizado / {baseLabel}</span></div></div><div><h3>{baseValue > 0 ? 'Cada resultado conta.' : 'Ainda sem uma base positiva.'}</h3><p>{baseValue > 0 ? `O saving real informado representa ${formatPercent(idea.actualSaving / baseValue * 100)} do valor ${baseLabel}.` : `O valor ${baseLabel} precisa ser maior que zero para calcular o percentual.`}</p><div className="id-variance"><span>Diferença: realizado − {baseLabel}</span><strong>{formatBRL(idea.actualSaving - baseValue)}</strong></div></div></div><p className="id-note">Comparação dos valores registrados na ideia. Zero pode representar um valor zerado ou ainda não estimado; não há detalhamento mensal nesta visão.</p></section>
      </>}

      {tab === 'actions' && <section className="id-card">{sectionHeading('FAÇA A IDEIA AVANÇAR', 'Ações e responsáveis', <Link className="id-text-link" to="/actions">Central de ações<ArrowUpRight size={14}/></Link>)}<p className="id-subtitle">Atividades com vínculo direto a esta ideia, ordenadas pelo prazo.</p><div className="id-action-filters">{[{ value: 'all', label: 'Todas', count: actions.length }, { value: 'open', label: 'Em aberto', count: openActions.length }, { value: 'overdue', label: 'Atrasadas', count: overdue.length }, { value: 'completed', label: 'Concluídas', count: completed.length }].map((item) => <button key={item.value} aria-pressed={actionFilter === item.value} onClick={() => setActionFilter(item.value)}>{item.label}<b>{item.count}</b></button>)}</div><div className="id-action-list">{visibleActions.map((action) => {
        const isOverdue = overdue.some((item) => item.id === action.id)
        const meeting = data.meetings.find((item) => item.id === action.meetingId)
        return <article key={action.id}><span className={`id-action-icon ${action.status === 'Completed' ? 'done' : action.status === 'Blocked' || isOverdue ? 'amber' : ''}`}>{action.status === 'Completed' ? <CheckCircle2 size={19}/> : <ListChecks size={19}/>}</span><div><div className="id-action-labels"><span>{action.origin}</span><span className={action.status === 'Blocked' ? 'amber' : ''}>{actionLabels[action.status]}</span></div><h3>{action.description}</h3><p><UserRound size={12}/>{action.owner || 'Responsável não informado'}<span>·</span>Prioridade {action.priority.toLowerCase()}</p>{meeting && <Link className="id-text-link" to={`/meetings/${encodeURIComponent(meeting.id)}`}>Reunião: {meeting.title}<ArrowUpRight size={12}/></Link>}</div><div className={`id-action-date ${isOverdue ? 'amber' : ''}`}><CalendarDays size={14}/><strong>{dateLabel(action.dueDate)}</strong><small>{isOverdue ? 'Prazo vencido' : 'Prazo da ação'}</small>{action.status === 'Completed' && <small>Concluída: {dateLabel(action.completedAt)}</small>}</div></article>
      })}</div>{!visibleActions.length && empty(actions.length ? 'Nenhuma ação neste filtro' : 'Nenhuma ação vinculada', actions.length ? 'Explore os demais filtros para acompanhar as atividades.' : 'As atividades aparecerão aqui quando forem vinculadas a esta ideia.')}</section>}

      {tab === 'validation' && <>
        <section className="id-card">{sectionHeading('CRITÉRIO E RASTREABILIDADE', 'Validação da oportunidade', editLink('Revisar cadastro'))}<div className="id-validation-method"><ShieldCheck size={25}/><div><span>Método informado</span><h3>{idea.validation || 'Método ainda não informado'}</h3><p>O método descreve como avaliar a ideia. O estágio atual está registrado como {idea.status}.</p></div></div><div className="id-facts"><div><span>Responsável pela ideia</span><strong>{idea.owner || 'Não informado'}</strong></div><div><span>Departamento</span><strong>{idea.department || 'Não informado'}</strong></div></div></section>
        <section className="id-card">{sectionHeading('CONEXÃO COM O REGISTRO EXTERNO', 'Acompanhamento do MBI', <Link className="id-text-link" to="/mbi">Central de MBI<ArrowUpRight size={14}/></Link>)}<div className="id-mbi-id"><Link2 size={19}/><div><span>Identificador vinculado</span><strong>{idea.mbiId ?? 'MBI pendente'}</strong></div>{!idea.mbiId && editLink('Vincular MBI')}</div>{mbiRecords.map((item) => <article className="id-mbi-record" key={item.id}><header><strong>{mbiLabels[item.status]}</strong><span>{item.owner || 'Responsável não informado'}</span></header><dl><div><dt>Data planejada</dt><dd>{dateLabel(item.plannedDate)}</dd></div><div><dt>Registro</dt><dd>{dateLabel(item.registeredAt)}</dd></div><div><dt>SLA informado</dt><dd>{item.slaDays} dias</dd></div></dl>{item.pending && <p className="id-mbi-pending"><Flag size={14}/>{item.pending}</p>}{item.note && <p className="id-description">{item.note}</p>}</article>)}{!mbiRecords.length && <p className="id-note">{idea.mbiId ? 'Há um identificador vinculado, mas nenhum registro de acompanhamento do MBI disponível para esta ideia.' : 'Vincule o identificador ao editar a ideia. O acompanhamento do MBI será exibido quando houver registros associados.'}</p>}</section>
      </>}

      {tab === 'evidence' && <section className="id-card">{sectionHeading('TORNE A MELHORIA VISÍVEL', 'Antes e depois', editLink('Gerenciar evidências'))}<p className="id-subtitle">Compare a situação original com a transformação. Clique em uma imagem para ampliar.</p>{evidenceError ? <div className="id-evidence-error" role="alert"><ImageIcon size={28}/><h3>Não foi possível carregar as evidências</h3><p>Os arquivos podem existir. Tente carregar novamente.</p><button className="id-primary" onClick={() => setRetryEvidence((value) => value + 1)}>Tentar novamente<ArrowRight size={14}/></button></div> : !evidenceReady ? <LoadingState label="Carregando evidências da ideia…"/> : <div className="id-evidence-grid">{(['before', 'after'] as const).map((kind) => {
        const photo = evidence[kind]
        return <article key={kind}><header><span>{kind === 'before' ? '01' : '02'}</span><div><h3>{kind === 'before' ? 'Antes' : 'Depois'}</h3><p>{kind === 'before' ? 'Situação original' : 'Resultado da melhoria'}</p></div>{photo && <CheckCircle2 size={17}/>}</header>{photo?.previewUrl ? <button className="id-evidence-photo" onClick={() => setZoomedPhoto(photo)} aria-label={`Ampliar foto ${kind === 'before' ? 'antes' : 'depois'}`}><img src={photo.previewUrl} alt={`Evidência ${kind === 'before' ? 'antes' : 'depois'} da melhoria`}/><span><Maximize2 size={15}/>Ampliar</span></button> : <div className="id-evidence-missing"><ImageIcon size={30}/><strong>{photo ? 'Prévia indisponível' : 'Uma imagem conta a história'}</strong><p>{photo ? 'O arquivo está registrado, mas não há uma prévia disponível.' : kind === 'before' ? 'Registre a condição antes da mudança.' : 'Mostre o resultado quando a melhoria acontecer.'}</p>{editLink(photo ? 'Revisar arquivo' : 'Adicionar evidência')}</div>}<footer>{photo ? <><strong>{photo.fileName}</strong><span>{dateLabel(photo.createdAt)} · {(photo.sizeBytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} MB</span></> : <span>Evidência ainda não adicionada</span>}</footer></article>
      })}</div>}</section>}

      {tab === 'history' && <section className="id-card">{sectionHeading('CADA PASSO DA JORNADA', 'Histórico da ideia', <button className="id-text-link" onClick={() => setNewestFirst(!newestFirst)}>{newestFirst ? 'Mais recentes primeiro' : 'Mais antigos primeiro'}<Clock3 size={14}/></button>)}<p className="id-subtitle">Somente as movimentações registradas para esta ideia.</p>{history.length ? <ol className="id-timeline">{history.map((item) => <li key={item.id}><span className="id-timeline-node"><Clock3 size={14}/></span><div><header><strong>{item.status}</strong><time dateTime={item.date}>{dateLabel(item.date)}</time></header>{item.note && <p>{item.note}</p>}<span><UserRound size={12}/>{item.author || 'Autor não informado'}</span></div></li>)}</ol> : empty('Ainda sem movimentações registradas', 'Os registros de evolução aparecerão aqui quando estiverem disponíveis.')}</section>}
    </motion.section>

    <aside className="id-sidebar"><section className="id-owner-card"><div className="id-eyebrow">QUEM FAZ ACONTECER</div><div className="id-owner"><span>{idea.owner.trim() ? idea.owner.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('') : <UserRound size={20}/>}</span><div><strong>{idea.owner || 'Responsável não informado'}</strong><small>Responsável pela ideia</small></div></div><dl><div><dt>Squad</dt><dd>{squad ? <Link to={`/squads/${encodeURIComponent(squad.id)}`}>{squad.name}<ArrowUpRight size={12}/></Link> : 'Não informado'}</dd></div><div><dt>Liderança</dt><dd>{squad?.leader || 'Não informada'}</dd></div><div><dt>Criada por</dt><dd>{idea.creator || 'Não informado'}</dd></div><div><dt>Data de criação</dt><dd>{dateLabel(idea.createdAt)}</dd></div></dl></section>
      <section className="id-attention"><header><span><Sparkles size={17}/>Pontos de atenção</span><b>{signals.length}</b></header>{signals.length ? <div>{signals.map((signal) => <button key={signal.title} onClick={() => selectTab(signal.tab)}><i className={signal.tone}/><div><strong>{signal.title}</strong><small>{signal.note}</small></div><ArrowUpRight size={13}/></button>)}</div> : <div className="id-no-alerts"><CheckCircle2 size={22}/><strong>Sem alertas nestes critérios</strong><p>Continue acompanhando o saving e os registros da ideia.</p></div>}<p className="id-attention-note">Leitura dos dados disponíveis: prazos, ações, MBI, estimativa e evidência do resultado.{!evidenceReady && ' Evidências ainda não verificadas.'}</p></section>
      <div className="id-side-note"><ShieldCheck size={14}/><p>Estágio, valores e datas refletem o cadastro da ideia. O histórico mostra apenas os eventos registrados.</p></div>
    </aside></div>
    {zoomedPhoto && <EvidenceViewer photo={zoomedPhoto} onClose={() => setZoomedPhoto(null)}/>}
  </div>
}
