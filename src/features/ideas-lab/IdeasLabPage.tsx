import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import * as Slider from '@radix-ui/react-slider'
import * as Popover from '@radix-ui/react-popover'
import { ArrowDownWideNarrow, ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, FlaskConical, GitBranch, LayoutDashboard, Lightbulb, ListFilter, Palette, Plus, Search, SlidersHorizontal, Sparkles, Target, TrendingUp, X } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { IDEA_STATUSES, IMPLEMENTED_IDEA_STATUS } from '../../lib/ideaStatus'
import { formatBRL } from '../../lib/utils/formatters'
import type { Idea, IdeaStatus } from '../../types/domain'
import { IdeaLabDetail } from './IdeaLabDetail'
import { InnovationLabLayout, ModernAnalyticsLayout } from './IdeaLabExperiments'
import './ideas-lab.css'

type View = 'overview' | 'explore' | 'flow'
type Metric = 'expectedSaving' | 'actualSaving' | 'forecastSaving'
type VisualStyle = 'enterprise-forest' | 'innovation-lab' | 'modern-analytics'
const visualStyleKey = 'idea-lab:visual-style:v1'
const visualStyles: { id: VisualStyle; label: string; description: string }[] = [
  { id: 'enterprise-forest', label: 'Enterprise Forest', description: 'Visão executiva e oportunidades em destaque' },
  { id: 'innovation-lab', label: 'Innovation Lab', description: 'Aceternity Bento Grid + React Bits Spotlight' },
  { id: 'modern-analytics', label: 'Modern Analytics', description: 'MUI X Data Grid + Magic UI Number Ticker' },
]
const initialVisualStyle = (): VisualStyle => {
  try {
    const stored = window.localStorage.getItem(visualStyleKey)
    return visualStyles.find((style) => style.id === stored)?.id ?? 'enterprise-forest'
  } catch { return 'enterprise-forest' }
}
const metricLabels: Record<Metric, string> = { expectedSaving: 'Saving estimado', actualSaving: 'Saving real', forecastSaving: 'Forecast' }
const stageLabels = ['Brainstorm', 'Registradas', 'Saving estimado', 'Aprovadas', 'Implementadas', 'Rejeitadas']
const views = [{ id: 'overview', label: 'Panorama', icon: LayoutDashboard }, { id: 'explore', label: 'Explorar ideias', icon: ListFilter }, { id: 'flow', label: 'Fluxo de ideias', icon: GitBranch }] as const
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const sum = (ideas: Idea[], metric: Metric) => ideas.reduce((total, idea) => total + idea[metric], 0)

export default function IdeasLabPage() {
  const { data, loading, error, reload } = useAppData()
  const reducedMotion = useReducedMotion()
  const [view, setView] = useState<View>('overview')
  const [visualStyle, setVisualStyle] = useState<VisualStyle>(initialVisualStyle)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<IdeaStatus | ''>('')
  const [squad, setSquad] = useState('')
  const [type, setType] = useState('')
  const [metric, setMetric] = useState<Metric>('expectedSaving')
  const [minimum, setMinimum] = useState<number | ''>('')
  const [maximum, setMaximum] = useState<number | ''>('')
  const [topOnly, setTopOnly] = useState(false)
  const [order, setOrder] = useState('desc')
  const [page, setPage] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const ideas = useMemo(() => data?.ideas ?? [], [data?.ideas])
  const bounds = useMemo(() => ({ low: Math.min(0, ...ideas.map((idea) => idea[metric])), high: Math.max(1, ...ideas.map((idea) => idea[metric])) }), [ideas, metric])
  const matches = useMemo(() => ideas.filter((idea) => {
    const text = `${idea.title} ${idea.mbiId ?? ''} ${idea.owner} ${idea.description} ${idea.tags.join(' ')}`
    return normalize(text).includes(normalize(query.trim())) && (!stage || idea.status === stage) && (!squad || idea.squadId === squad) && (!type || idea.type === type) && (minimum === '' || idea[metric] >= minimum) && (maximum === '' || idea[metric] <= maximum)
  }).sort((a, b) => b[metric] - a[metric] || a.title.localeCompare(b.title, 'pt-BR')), [ideas, query, stage, squad, type, minimum, maximum, metric])
  const filtered = useMemo(() => {
    const result = topOnly ? matches.slice(0, 10) : matches
    return order === 'asc' ? [...result].reverse() : result
  }, [matches, topOnly, order])
  const ranked = [...filtered].sort((a, b) => b[metric] - a[metric])
  const total = sum(filtered, metric)
  const implemented = filtered.filter((idea) => idea.status === IMPLEMENTED_IDEA_STATUS).length
  const selected = ideas.find((idea) => idea.id === selectedId)
  const pageCount = Math.max(1, Math.ceil(filtered.length / 10))
  const currentPage = Math.min(page, pageCount - 1)
  const filteredOn = Boolean(query || stage || squad || type || minimum !== '' || maximum !== '' || topOnly)
  const reset = () => { setQuery(''); setStage(''); setSquad(''); setType(''); setMinimum(''); setMaximum(''); setTopOnly(false); setPage(0) }
  const preset = (value: number | 'top' | '') => { setMinimum(typeof value === 'number' ? value : ''); setMaximum(''); setTopOnly(value === 'top'); setOrder('desc'); setPage(0) }
  const chooseStage = (value: IdeaStatus) => { setStage(stage === value ? '' : value); setPage(0) }
  const squadName = (id: string) => data?.squads.find((item) => item.id === id)?.name ?? 'Sem squad'
  const openIdea = (idea: Idea) => setSelectedId(idea.id)
  const chooseVisualStyle = (style: VisualStyle) => {
    setVisualStyle(style)
    try { window.localStorage.setItem(visualStyleKey, style) } catch { /* Browsers may block local storage. */ }
  }
  const statusBadge = (idea: Idea) => <span className={`il-stage-badge il-stage-${IDEA_STATUSES.indexOf(idea.status)}`}><i/>{idea.status}</span>
  const empty = <div className="il-empty"><Search size={28}/><h3>Nenhuma ideia nesta seleção</h3><p>Ajuste a faixa de saving ou limpe os filtros para explorar novamente.</p><button onClick={reset}>Limpar filtros <ArrowRight size={15}/></button></div>
  if (loading) return <LoadingState label="Preparando seu panorama de ideias…"/>
  if (error || !data) return <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()}/>

  const legacyTheme = visualStyle === 'innovation-lab' ? ' il-theme-dark-innovation' : visualStyle === 'modern-analytics' ? ' il-theme-clean-analytics' : ''
  const experimentProps = { ideas, filtered, ranked, metric, metricLabel: metricLabels[metric], view, stage, chooseStage, openIdea, squadName, setView }
  return <div className={`ideas-lab il-theme-${visualStyle}${legacyTheme}`}>
    <header className="il-heading"><div><div className="il-eyebrow"><FlaskConical size={14}/> IDEA LAB <span>ABA DE TESTE</span></div><h1>Boas ideias. <em>Grandes resultados.</em></h1><p>Encontre oportunidades, acompanhe a evolução e entenda o valor de cada ideia.</p></div><div className="il-heading-actions"><Popover.Root><Popover.Trigger className="il-style-trigger" aria-label="Estilo visual"><Palette size={16}/>Estilo visual</Popover.Trigger><Popover.Portal><Popover.Content className="il-style-menu" sideOffset={8} align="end"><strong>Estilo visual</strong><p>Escolha como explorar o mesmo portfólio.</p><div role="group" aria-label="Experiências visuais">{visualStyles.map((style) => <Popover.Close key={style.id} className="il-style-option" aria-pressed={visualStyle === style.id} onClick={() => chooseVisualStyle(style.id)}><span className={`il-style-swatch il-style-swatch-${style.id}`} aria-hidden="true"/><span><b>{style.label}</b><small>{style.description}</small></span>{visualStyle === style.id && <Check size={16} aria-hidden="true"/>}</Popover.Close>)}</div></Popover.Content></Popover.Portal></Popover.Root><Link to="/ideas/new" className="il-primary"><Plus size={17}/>Nova ideia</Link></div></header>
    <div className="il-navigation"><nav aria-label="Visões do laboratório">{views.map(({ id, label, icon: Icon }) => <button key={id} aria-pressed={view === id} className={view === id ? 'active' : ''} onClick={() => setView(id)}><Icon size={16}/>{label}{view === id && <motion.span className="il-tab-line" layoutId="lab-tab" transition={{ duration: reducedMotion ? 0 : .2 }}/>}</button>)}</nav><span className="il-live"><i/>Seu portfólio de ideias</span></div>

    <section className="il-metrics" aria-label="Indicadores da seleção">
      <article className="il-metric il-metric-main"><div><span>Forecast · seleção</span><TrendingUp size={19}/></div><strong title={formatBRL(sum(filtered, 'forecastSaving'))}>{formatBRL(sum(filtered, 'forecastSaving'), true)}</strong><small>{filtered.length} ideias no recorte atual <ArrowUpRight size={15}/></small></article>
      <article className="il-metric"><div><span>Ideias em foco</span><Lightbulb size={18}/></div><strong>{filtered.length.toLocaleString('pt-BR')}<small> / {ideas.length.toLocaleString('pt-BR')}</small></strong><small>{filteredOn ? 'Filtros aplicados ao portfólio' : 'Todo o portfólio, em um só lugar'}</small></article>
      <article className="il-metric"><div><span>Saving real · seleção</span><Target size={18}/></div><strong title={formatBRL(sum(filtered, 'actualSaving'))}>{formatBRL(sum(filtered, 'actualSaving'), true)}</strong><small>Resultado informado nas ideias</small></article>
      <article className="il-metric"><div><span>Implementadas · LI5</span><Check size={18}/></div><strong>{implemented}<small> ideias</small></strong><small>{filtered.length ? Math.round(implemented / filtered.length * 100) : 0}% das ideias desta seleção</small></article>
    </section>

    <section className="il-filter-panel" aria-label="Filtros de ideias">
      <div className="il-filter-top"><label className="il-search"><Search size={18}/><input aria-label="Buscar ideias no laboratório" placeholder="Busque uma ideia, responsável, MBI ou palavra-chave…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }}/>{query && <button aria-label="Limpar busca" onClick={() => { setQuery(''); setPage(0) }}><X size={15}/></button>}</label><select aria-label="Filtrar por squad" value={squad} onChange={(event) => { setSquad(event.target.value); setPage(0) }}><option value="">Todos os squads</option>{data.squads.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select aria-label="Filtrar por tipo" value={type} onChange={(event) => { setType(event.target.value); setPage(0) }}><option value="">Todos os tipos</option>{['Package', 'Parts', 'Process'].map((item) => <option key={item}>{item}</option>)}</select><button className="il-advanced-trigger" aria-expanded={advancedOpen} aria-controls="il-advanced-filters" onClick={() => setAdvancedOpen(!advancedOpen)}><SlidersHorizontal size={15}/>Filtros avançados{(minimum !== '' || maximum !== '' || topOnly) && <i aria-label="Filtros avançados ativos"/>}</button></div>
      <div id="il-advanced-filters" className="il-value-filter" hidden={!advancedOpen}><div className="il-value-intro"><span><SlidersHorizontal size={16}/>Encontre o maior impacto</span><select aria-label="Valor usado no filtro" value={metric} onChange={(event) => { setMetric(event.target.value as Metric); setMinimum(''); setMaximum(''); setPage(0) }}>{Object.entries(metricLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><div className="il-range-wrap"><div className="il-range-labels"><span>{minimum === '' ? 'Sem mínimo' : formatBRL(minimum, true)}</span><span>{maximum === '' ? 'Sem máximo' : formatBRL(maximum, true)}</span></div><Slider.Root className="il-slider" min={bounds.low} max={bounds.high} step={.01} minStepsBetweenThumbs={0} value={[Math.max(bounds.low, Math.min(bounds.high, minimum === '' ? bounds.low : minimum)), Math.max(bounds.low, Math.min(bounds.high, maximum === '' ? bounds.high : maximum))]} onValueChange={([low, high]) => { setMinimum(low === bounds.low ? '' : low); setMaximum(high === bounds.high ? '' : high); setTopOnly(false); setPage(0) }}><Slider.Track className="il-slider-track"><Slider.Range className="il-slider-range"/></Slider.Track><Slider.Thumb className="il-slider-thumb" aria-label="Saving mínimo" aria-valuetext={formatBRL(minimum === '' ? bounds.low : minimum)}/><Slider.Thumb className="il-slider-thumb" aria-label="Saving máximo" aria-valuetext={formatBRL(maximum === '' ? bounds.high : maximum)}/></Slider.Root><div className="il-range-inputs"><label>De R$ <input type="number" step="any" aria-label="Valor mínimo em reais" placeholder="Sem mínimo" value={minimum} onChange={(event) => { setMinimum(event.target.value === '' ? '' : Number(event.target.value)); setTopOnly(false); setPage(0) }}/></label><span>—</span><label>Até R$ <input type="number" step="any" aria-label="Valor máximo em reais" placeholder="Sem máximo" value={maximum} onChange={(event) => { setMaximum(event.target.value === '' ? '' : Number(event.target.value)); setTopOnly(false); setPage(0) }}/></label></div></div><div className="il-presets"><span>ATALHOS DE VALOR</span><div>{([{ label: 'Todos', value: '' }, { label: '≥ 100 mil', value: 100000 }, { label: '≥ 500 mil', value: 500000 }, { label: 'Top 10', value: 'top' }] as const).map((item) => <button key={item.label} aria-pressed={item.value === 'top' ? topOnly : !topOnly && minimum === item.value && maximum === ''} onClick={() => preset(item.value)}>{item.value === 'top' && <Sparkles size={13}/>} {item.label}</button>)}</div></div></div>
      <div className="il-filter-foot"><div aria-live="polite"><b>{filtered.length} ideias</b><span>·</span><span>{formatBRL(total)} em {metricLabels[metric].toLowerCase()}</span>{stage && <button className="il-filter-chip" onClick={() => { setStage(''); setPage(0) }}>{stage}<X size={12}/></button>}</div><button className="il-reset" onClick={reset} disabled={!filteredOn}><X size={13}/>Limpar filtros</button></div>
      {minimum !== '' && maximum !== '' && minimum > maximum && <p className="il-range-warning" role="status">O valor mínimo está acima do máximo. Ajuste a faixa para encontrar ideias.</p>}
    </section>

    {visualStyle === 'innovation-lab' && <InnovationLabLayout {...experimentProps}/>} {visualStyle === 'modern-analytics' && <ModernAnalyticsLayout {...experimentProps}/>}
    <AnimatePresence mode="wait"><motion.div className={visualStyle === 'enterprise-forest' ? '' : 'il-legacy-content'} key={view} initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .16 }}>
      {view === 'overview' && <div className="il-overview">
        <section className="il-panel il-funnel"><div className="il-section-heading"><div><span className="il-eyebrow">DA OPORTUNIDADE AO RESULTADO</span><h2>Onde as ideias estão</h2></div><button onClick={() => setView('flow')}>Ver fluxo <ArrowUpRight size={16}/></button></div><p className="il-subtitle">Explore uma etapa para concentrar sua análise.</p><div className="il-funnel-bars">{IDEA_STATUSES.map((status, index) => {
          const stageIdeas = filtered.filter((idea) => idea.status === status)
          const count = stageIdeas.length
          return <button key={status} className={`il-funnel-stage il-stage-${index} ${stage === status ? 'selected' : ''}`} aria-pressed={stage === status} onClick={() => chooseStage(status)}><div className="il-funnel-count">{count}<span>ideias</span></div><div className="il-funnel-bar-space"><div style={{ width: `${Math.max(0, count / Math.max(1, ...IDEA_STATUSES.map((value) => filtered.filter((idea) => idea.status === value).length)) * 100)}%` }}/></div><span className="il-funnel-code">LI{index + 1}</span><strong>{stageLabels[index]}</strong><small>{formatBRL(sum(stageIdeas, metric), true)}</small></button>
        })}</div></section>
        <section className="il-panel il-ranking"><div className="il-section-heading"><div><span className="il-eyebrow">PRIORIZE SEU PRÓXIMO PASSO</span><h2>Maiores oportunidades</h2></div><span className="il-round-icon"><TrendingUp size={19}/></span></div><p className="il-subtitle">As 5 maiores ideias por {metricLabels[metric].toLowerCase()}.</p>{ranked.length ? <div className="il-ranked-list">{ranked.slice(0, 5).map((idea, index) => <button key={idea.id} onClick={() => openIdea(idea)}><span className="il-rank-number">{String(index + 1).padStart(2, '0')}</span><div><strong>{idea.title}</strong><span>{squadName(idea.squadId)}</span><div className="il-rank-track"><i style={{ width: `${Math.max(0, idea[metric]) / Math.max(1, ranked[0][metric]) * 100}%` }}/></div></div><b title={formatBRL(idea[metric])}>{formatBRL(idea[metric], true)}</b><ArrowUpRight size={15}/></button>)}</div> : empty}<button className="il-ranking-footer" onClick={() => { preset('top'); setView('explore') }}>Explorar as 10 maiores <ArrowRight size={16}/></button></section>
        <div className="il-insight"><span className="il-round-icon"><Sparkles size={20}/></span><div><strong>{ranked.length ? 'Seu próximo resultado começa por uma boa prioridade.' : 'O próximo resultado começa com uma ideia.'}</strong><p>{ranked.length ? `As ${Math.min(5, ranked.length)} maiores ideias somam ${formatBRL(sum(ranked.slice(0, 5), metric), true)} em ${metricLabels[metric].toLowerCase()}. Abra uma ideia para entender seu estágio e os valores informados.` : 'Cadastre uma oportunidade ou amplie os filtros para começar a explorar.'}</p></div><button onClick={() => setView('explore')}>Explorar ideias <ArrowRight size={17}/></button></div>
      </div>}

      {view === 'explore' && <section className="il-panel il-explorer"><div className="il-section-heading"><div><span className="il-eyebrow">DO POTENCIAL À AÇÃO</span><h2>Explore seu portfólio <span>{filtered.length}</span></h2></div><label className="il-sort"><ArrowDownWideNarrow size={16}/><select aria-label="Ordenar ideias por valor" value={order} onChange={(event) => { setOrder(event.target.value); setPage(0) }}><option value="desc">Maior valor primeiro</option><option value="asc">Menor valor primeiro</option></select></label></div><div className="il-stage-filters" aria-label="Filtrar por etapa"><button aria-pressed={!stage} onClick={() => { setStage(''); setPage(0) }}>Todas as etapas</button>{IDEA_STATUSES.map((status, index) => <button key={status} aria-pressed={stage === status} onClick={() => chooseStage(status)}>LI{index + 1} · {stageLabels[index]}</button>)}</div>{filtered.length ? <><div className="il-table-scroll"><table className="il-table"><caption className="il-sr-only">Ideias filtradas e ordenadas por {metricLabels[metric].toLowerCase()}</caption><thead><tr><th>Ideia / responsável</th><th>Etapa</th><th>Squad / tipo</th><th aria-sort={order === 'desc' ? 'descending' : 'ascending'}><button onClick={() => { setOrder(order === 'desc' ? 'asc' : 'desc'); setPage(0) }}>{metricLabels[metric]} <ArrowDownWideNarrow size={14}/></button></th><th>Saving real</th><th><span className="il-sr-only">Detalhes</span></th></tr></thead><tbody>{filtered.slice(currentPage * 10, currentPage * 10 + 10).map((idea) => <tr key={idea.id}><td><button className="il-idea-title" onClick={() => openIdea(idea)}>{idea.title}</button><span className="il-table-meta">{idea.mbiId ?? 'MBI pendente'} <i>·</i> {idea.owner || 'Sem responsável'}</span></td><td>{statusBadge(idea)}</td><td><strong className="il-squad-name">{squadName(idea.squadId)}</strong><span className="il-table-meta">{idea.type}</span></td><td className="il-money"><strong>{formatBRL(idea[metric])}</strong><div className="il-table-value-bar"><i style={{ width: `${Math.max(0, idea[metric]) / Math.max(1, ranked[0]?.[metric] ?? 1) * 100}%` }}/></div></td><td className="il-money il-actual">{formatBRL(idea.actualSaving)}</td><td><button className="il-open" aria-label={`Abrir detalhes: ${idea.title}`} onClick={() => openIdea(idea)}><ArrowUpRight size={17}/></button></td></tr>)}</tbody></table></div><div className="il-pagination"><span>{currentPage * 10 + 1}–{Math.min((currentPage + 1) * 10, filtered.length)} de {filtered.length} ideias</span><div><button aria-label="Página anterior" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16}/></button><span>{currentPage + 1} / {pageCount}</span><button aria-label="Próxima página" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16}/></button></div></div></> : empty}</section>}

      {view === 'flow' && <section className="il-flow-section"><div className="il-section-heading"><div><span className="il-eyebrow">CADA IDEIA TEM UMA JORNADA</span><h2>Um fluxo. Todas as oportunidades.</h2></div><span className="il-subtitle">Clique em um cartão para acompanhar</span></div><div className="il-flow">{IDEA_STATUSES.map((status, index) => {
        const stageIdeas = filtered.filter((idea) => idea.status === status)
        return <section className={`il-flow-column il-stage-${index}`} key={status}><header><span>LI{index + 1}</span><b>{stageIdeas.length}</b><h3>{stageLabels[index]}</h3><small>{formatBRL(sum(stageIdeas, metric), true)}</small></header><div className="il-flow-cards">{stageIdeas.slice(0, 12).map((idea) => <button key={idea.id} onClick={() => openIdea(idea)}><span className="il-flow-type">{idea.type}<ArrowUpRight size={14}/></span><strong>{idea.title}</strong><span className="il-flow-owner">{idea.owner || 'Sem responsável'}</span><div><b>{formatBRL(idea[metric], true)}</b><span>{squadName(idea.squadId)}</span></div></button>)}{!stageIdeas.length && <p className="il-flow-empty">Nenhuma ideia nesta etapa com os filtros atuais.</p>}{stageIdeas.length > 12 && <button className="il-flow-more" onClick={() => { setStage(status); setView('explore'); setPage(0) }}>Ver todas as {stageIdeas.length} ideias <ArrowRight size={14}/></button>}</div></section>
      })}</div></section>}
    </motion.div></AnimatePresence>
    <footer className="il-footnote"><FlaskConical size={13}/><span>Experiência em teste · Os valores e estágios vêm das ideias cadastradas. Estimativa, forecast e resultado real são medidas distintas.</span></footer>
    {selected && <IdeaLabDetail key={selected.id} idea={selected} squadName={squadName(selected.squadId)} onClose={() => setSelectedId(null)}/>}
  </div>
}
