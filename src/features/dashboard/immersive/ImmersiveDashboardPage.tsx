import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import GridLayout, { useContainerWidth, type Layout } from 'react-grid-layout'
import { ActionIcon, Alert, Button, MultiSelect, Paper, Select, Tabs, TextInput, Tooltip } from '@mantine/core'
import { BarChart3, Check, Expand, Grip, LayoutDashboard, Lightbulb, LogOut, Pencil, RefreshCw, RotateCcw, Users, X } from 'lucide-react'
import { useAppData } from '../../../app/providers/DataProvider'
import { useAuth } from '../../../app/providers/AuthProvider'
import { ErrorState, LoadingState } from '../../../components/feedback/States'
import { formatBRL, formatPercent } from '../../../lib/utils/formatters'
import { IDEA_STATUSES } from '../../../lib/ideaStatus'
import { defaultLayout, gridColumns, keyboardLayout, loadLayouts, saveLayouts, widgetIds, type Breakpoint } from './layouts'
import { eligibleIdeas, emptyFilters, reconcileFilters, selectDashboard, type DashboardFilters, type DashboardPageId } from './model'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'
import { DashboardTheme } from './DashboardTheme'
import { MonthlyChart, ComparisonChart } from './DashboardCharts'
import './immersive.css'

const money = (value: number) => formatBRL(value, true)
const percent = (value: number | null) => value === null ? '—' : formatPercent(value)
const HighchartsSquadWidget = lazy(() => import('./HighchartsSquadWidget'))
const pageLabels = { executive: 'Executivo', squads: 'Squads', ideas: 'Ideias', highcharts: 'Highcharts' }
const pageIcons = { executive: LayoutDashboard, squads: Users, ideas: Lightbulb, highcharts: BarChart3 }
function Kpi({ title, value, hint, accent = false }: { title: string; value: string; hint: string; accent?: boolean }) {
  return <div className={`immersive-kpi ${accent ? 'accent' : ''}`}><span>{title}</span><strong title={value}>{value}</strong><small>{hint}</small></div>
}

/** Each authenticated user's layout is mounted separately, including after an account switch. */
export default function ImmersiveDashboardPage() {
  const { profile } = useAuth()
  return <DashboardTheme key={profile?.id}><ImmersiveWorkspace userId={profile?.id ?? 'anonymous'}/></DashboardTheme>
}

function ImmersiveWorkspace({ userId }: { userId: string }) {
  const { data, loading, error, reload } = useAppData()
  const navigate = useNavigate()
  const [page, setPage] = useState<DashboardPageId>('executive')
  const [filters, setFilters] = useState<DashboardFilters>(emptyFilters)
  const [saved, setSaved] = useState(() => loadLayouts(userId))
  const [layouts, setLayouts] = useState(saved)
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [selectedWidget, setSelectedWidget] = useState<string | null>(null)
  const { width, containerRef, mounted } = useContainerWidth()
  const [boardHeight, setBoardHeight] = useState(600)
  const ownsFullscreen = useRef(false)
  const active = useRef(false)
  const breakpoint: Breakpoint = width >= 1200 ? 'desktop' : width >= 768 ? 'tablet' : 'mobile'
  const cols = gridColumns[breakpoint]
  const effectiveFilters = useMemo(() => data ? reconcileFilters(data, filters) : filters, [data, filters])
  const model = useMemo(() => data ? selectDashboard(data, effectiveFilters) : null, [data, effectiveFilters])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver(entries => setBoardHeight(entries[0].contentRect.height))
    observer.observe(element)
    return () => observer.disconnect()
  }, [containerRef])

  useEffect(() => {
    active.current = true
    ownsFullscreen.current = document.fullscreenElement === document.documentElement
    const sync = () => { ownsFullscreen.current = document.fullscreenElement === document.documentElement }
    document.addEventListener('fullscreenchange', sync)
    return () => {
      active.current = false
      document.removeEventListener('fullscreenchange', sync)
      // React StrictMode replays effects on mount; only exit after a real unmount.
      queueMicrotask(() => {
        if (!active.current && ownsFullscreen.current && document.fullscreenElement === document.documentElement) void document.exitFullscreen?.().catch(() => undefined)
      })
    }
  }, [])

  const requestFullscreen = () => {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().then(() => { ownsFullscreen.current = true }).catch(() => setNotice('Modo imersivo ativo. A tela cheia do navegador não está disponível.'))
  }
  const changeFilter = (key: 'departments' | 'squads' | 'ideas', values: string[]) => {
    if (editing || !data) return
    setFilters(reconcileFilters(data, { ...effectiveFilters, [key]: values }))
  }
  const pick = (key: 'departments' | 'squads' | 'ideas') => editing ? undefined : (id: string) => changeFilter(key, effectiveFilters[key].includes(id) ? effectiveFilters[key].filter(value => value !== id) : [id])
  const setPageLayout = (layout: Layout) => setLayouts(current => ({ ...current, [page]: { ...current[page], [breakpoint]: layout.map(row => ({ ...row })) } }))
  const finishEdit = () => {
    const stored = saveLayouts(userId, layouts)
    setSaved(layouts); setEditing(false)
    setNotice(stored ? 'Layout salvo neste navegador.' : 'Layout aplicado nesta sessão. Não foi possível salvar neste navegador.')
  }
  const periodLabel = effectiveFilters.period === 'year' ? 'ano completo' : `acumulado até ${model?.throughMonth ? model.throughMonth.toString().padStart(2, '0') : '—'}/${model?.year}`
  const actualHint = model?.monthlyAvailable ? periodLabel : 'Sem detalhamento mensal; consulte o total anual'
  const hasLegacy = model?.ideaRows.some(row => !row.monthlyAvailable)
  const titles: Record<string, string> = {
    monthly: 'Evolução mensal', cumulative: 'Evolução acumulada', departments: 'Saving anual por departamento',
    'squad-ranking': 'Saving realizado por squad', 'squad-comparison': 'Realizado × Forecast × Aprovado', 'squad-approval': 'Aprovação por squad', 'squad-table': 'Comparativo de squads',
    stages: 'Ideias por estágio', 'idea-ranking': 'Top 10 · Saving realizado por ideia', 'idea-table': 'Portfólio de ideias',
    'highcharts-squads': 'Highcharts · Análises',
  }
  const widgetLabels: Record<string, string> = { ...titles, target: 'Meta anual', actual: 'Saving realizado', achievement: 'Atingimento anual', forecast: 'Forecast anual', gap: 'Gap anual', 'idea-total': 'Total de ideias', 'idea-approved': 'Ideias aprovadas', 'idea-implemented': 'Ideias implementadas', 'idea-approval': 'Taxa de aprovação' }
  const renderWidget = (id: string): ReactNode => {
    if (!model || !data) return null
    const actual = model.actual === null ? '—' : money(model.actual)
    const resultFields = [{ key: 'actual', name: hasLegacy ? 'Realizado anual' : 'Realizado', color: '#0879be' }]
    switch (id) {
      case 'highcharts-squads': return <Suspense fallback={<LoadingState label="Carregando gráficos Highcharts…"/>}><HighchartsSquadWidget model={model} editing={editing}/></Suspense>
      case 'target': return <Kpi title="Meta anual do programa" value={money(model.target)} hint="R$ 1,25 milhão por mês"/>
      case 'actual': return <Kpi title="Saving realizado" value={actual} hint={actualHint} accent/>
      case 'achievement': return <Kpi title="Atingimento anual" value={percent(model.achievement)} hint={`${percent(model.periodAchievement)} da meta do período (${money(model.periodTarget)})`} accent/>
      case 'forecast': return <Kpi title="Forecast anual" value={money(model.annualForecast)} hint={`projeção ${model.year}`}/>
      case 'gap': return <Kpi title="Gap para meta anual" value={model.gap === null ? '—' : money(model.gap)} hint="meta anual menos realizado"/>
      case 'idea-total': return <Kpi title="Ideias na seleção" value={String(model.ideas.length)} hint="portfólio cadastrado"/>
      case 'idea-approved': return <Kpi title="Ideias aprovadas" value={String(model.approvedCount)} hint="LI4 + LI5" accent/>
      case 'idea-implemented': return <Kpi title="Ideias implementadas" value={String(model.implementedCount)} hint="LI5"/>
      case 'idea-approval': return <Kpi title="Taxa de aprovação" value={percent(model.approval)} hint="LI4 + LI5 ÷ total de ideias" accent/>
      case 'monthly': return <MonthlyChart rows={model.series} description={`Evolução mensal de realizado, forecast e meta do programa em ${model.year}`} editing={editing}/>
      case 'cumulative': return <MonthlyChart rows={model.cumulative} description={`Evolução acumulada de realizado, forecast e meta do programa em ${model.year}`} editing={editing}/>
      case 'departments': return <ComparisonChart description={titles['departments']} editing={editing} rows={model.departments.map(row => ({ ...row }))} fields={resultFields} onPick={pick('departments')}/>
      case 'squad-ranking': return <ComparisonChart description={titles['squad-ranking']} editing={editing} rows={model.squads.map(row => ({ ...row }))} fields={resultFields} onPick={pick('squads')}/>
      case 'squad-comparison': return <ComparisonChart description={titles['squad-comparison']} editing={editing} rows={model.squads.map(row => ({ ...row }))} fields={[...resultFields, { key: 'forecast', name: 'Forecast anual', color: '#00a9b7' }, { key: 'approved', name: 'Aprovado anual', color: '#b79355' }]} onPick={pick('squads')}/>
      case 'squad-approval': return <ComparisonChart description={titles['squad-approval']} editing={editing} rows={model.squads.map(row => ({ ...row }))} fields={[{ key: 'approval', name: 'Aprovação', color: '#00a9b7' }]} onPick={pick('squads')} percentage/>
      case 'stages': return <ComparisonChart description={titles['stages']} editing={editing} rows={IDEA_STATUSES.map(status => ({ id: status, name: status, count: model.ideas.filter(idea => idea.status === status).length }))} fields={[{ key: 'count', name: 'Ideias', color: '#0879be' }]} counts/>
      case 'idea-ranking': return <ComparisonChart description={titles['idea-ranking']} editing={editing} rows={model.ideaRows.map(row => ({ ...row }))} fields={resultFields} onPick={pick('ideas')}/>
      case 'squad-table': return <div className="immersive-table-scroll"><table><caption className="sr-only">Comparativo de squads</caption><thead><tr><th>Squad</th><th>Realizado</th><th>Forecast anual</th><th>Aprovado anual</th><th>Aprovação</th></tr></thead><tbody>{model.squads.map(row => <tr key={row.id}><th><button disabled={editing} onClick={() => pick('squads')?.(row.id)}>{row.name}</button></th><td>{money(row.actual)}{row.annual && <small>Total anual</small>}</td><td>{money(row.forecast)}</td><td>{money(row.approved)}</td><td>{percent(row.approval)}</td></tr>)}</tbody></table>{!model.squads.length && <div className="immersive-empty">Nenhum squad nesta seleção.</div>}</div>
      case 'idea-table': {
        const rows = model.ideaRows.filter(row => `${row.name} ${row.idea.mbiId ?? ''} ${row.idea.owner}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
        return <><TextInput className="immersive-table-search" size="xs" aria-label="Pesquisar ideias na tabela" placeholder="Pesquisar ideia, MBI ou responsável…" value={query} onChange={event => setQuery(event.target.value)}/><div className="immersive-table-scroll"><table><caption className="sr-only">Portfólio de ideias</caption><thead><tr><th>Ideia</th><th>Estágio</th><th>Realizado</th><th>Forecast anual</th><th>Detalhes</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><th><button disabled={editing} onClick={() => pick('ideas')?.(row.id)}>{row.name}</button><small>{row.idea.mbiId ?? 'MBI pendente'} · {row.idea.owner}</small></th><td>{row.idea.status}</td><td>{money(row.actual)}{row.annual && <small>Total anual</small>}</td><td>{money(row.forecast)}</td><td><Link aria-label={`Abrir ideia ${row.name}`} to={`/ideas/${row.id}`}>Abrir ↗</Link></td></tr>)}</tbody></table>{!rows.length && <div className="immersive-empty">Nenhuma ideia encontrada.</div>}</div></>
      }
    }
  }
  const activeChips = [
    ...effectiveFilters.departments.map(id => ({ key: 'departments' as const, id, name: id })),
    ...effectiveFilters.squads.map(id => ({ key: 'squads' as const, id, name: data?.squads.find(row => row.id === id)?.name ?? id })),
    ...effectiveFilters.ideas.map(id => ({ key: 'ideas' as const, id, name: data?.ideas.find(row => row.id === id)?.title ?? id })),
  ]

  return <div className={`immersive-dashboard ${editing ? 'is-editing' : ''}`}>
    <header className="immersive-toolbar">
      <div className="immersive-brand"><BarChart3 size={22}/><div><h1>Cost Reduction</h1><span>{model?.year ?? 'Programa'} · {pageLabels[page]}</span></div></div>
      <div className="immersive-filters">
        <MultiSelect className="immersive-filter" aria-label="Filtrar Departamentos" placeholder="Departamentos" data={[...new Set(data?.ideas.map(idea => idea.department) ?? [])].sort()} value={effectiveFilters.departments} onChange={values => changeFilter('departments', values)} searchable clearable clearButtonProps={{ 'aria-hidden': false, tabIndex: 0, 'aria-label': 'Limpar departamentos' }} nothingFoundMessage="Nenhum departamento encontrado" disabled={editing}/>
        <MultiSelect className="immersive-filter" aria-label="Filtrar Squads" placeholder="Squads" data={data?.squads.map(row => ({ value: row.id, label: row.name })) ?? []} value={effectiveFilters.squads} onChange={values => changeFilter('squads', values)} searchable clearable clearButtonProps={{ 'aria-hidden': false, tabIndex: 0, 'aria-label': 'Limpar squads' }} nothingFoundMessage="Nenhum squad encontrado" disabled={editing}/>
        <MultiSelect className="immersive-filter immersive-idea-filter" aria-label="Filtrar Ideias" placeholder="Ideias" data={data ? eligibleIdeas(data, effectiveFilters).map(row => ({ value: row.id, label: `${row.mbiId ? `${row.mbiId} · ` : ''}${row.title}` })) : []} value={effectiveFilters.ideas} onChange={values => changeFilter('ideas', values)} searchable clearable clearButtonProps={{ 'aria-hidden': false, tabIndex: 0, 'aria-label': 'Limpar ideias' }} nothingFoundMessage="Nenhuma ideia encontrada" disabled={editing}/>
        <Select className="immersive-period" aria-label="Período do dashboard imersivo" value={effectiveFilters.period} onChange={value => { if (!editing && value) setFilters({ ...effectiveFilters, period: value as DashboardFilters['period'] }) }} data={[{ value: 'ytd', label: 'Ano até o momento' }, { value: 'year', label: 'Ano completo' }]} allowDeselect={false} disabled={editing}/>
      </div>
      <div className="immersive-actions">
        <Tooltip label="Tela cheia do navegador"><ActionIcon aria-label="Tela cheia do navegador" onClick={requestFullscreen}><Expand size={16}/></ActionIcon></Tooltip>
        <Tooltip label="Atualizar"><ActionIcon disabled={loading || editing} onClick={() => void reload()} aria-label="Atualizar"><RefreshCw size={16}/></ActionIcon></Tooltip>
        {!editing ? <Tooltip label="Editar layout"><ActionIcon onClick={() => { setEditing(true); setNotice(''); setSelectedWidget(widgetIds[page][0]) }} aria-label="Editar layout"><Pencil size={16}/></ActionIcon></Tooltip> : <>
          <Button variant="filled" onClick={finishEdit} leftSection={<Check size={15}/>}>Salvar</Button><Button variant="default" onClick={() => { setLayouts(saved); setEditing(false); setNotice('Alterações de layout canceladas.') }}>Cancelar</Button><Button variant="subtle" title="Restaurar padrão desta página e tamanho de tela" onClick={() => setPageLayout(defaultLayout(page, breakpoint))} leftSection={<RotateCcw size={15}/>}>Restaurar padrão</Button>
        </>}
        <Button variant="default" onClick={() => navigate('/dashboard')} leftSection={<LogOut size={16}/>}>Sair</Button>
      </div>
    </header>
    <div className="immersive-context">
      <span>{model?.filtered ? 'Contribuição da seleção para a meta do programa' : 'Visão do programa'} · Meta anual R$ 15 milhões</span>
      {activeChips.map(chip => <Button key={`${chip.key}-${chip.id}`} className="immersive-chip" disabled={editing} onClick={() => changeFilter(chip.key, effectiveFilters[chip.key].filter(id => id !== chip.id))} aria-label={`Remover filtro ${chip.name}`} rightSection={<X size={12}/>}>{chip.name}</Button>)}
      {activeChips.length > 0 && <Button className="immersive-clear" variant="subtle" disabled={editing} onClick={() => setFilters({ ...emptyFilters(), period: effectiveFilters.period })}>Limpar filtros</Button>}
    </div>
    {editing && <Alert className="immersive-edit-help" variant="light">Arraste pela alça ou redimensione pelo canto. Na alça: setas movem; Shift + setas redimensionam. Salvar aplica todas as páginas editadas.</Alert>}
    <div role="status">{notice && <Alert className="immersive-notice" variant="light">{notice}</Alert>}</div>
    {model && hasLegacy && <Alert color="yellow" variant="light" className="immersive-data-note">Sem detalhamento mensal disponível para {model.ideaRows.filter(row => !row.monthlyAvailable).length} ideia(s). {page === 'highcharts' ? 'A evolução mensal usa os registros datados disponíveis; comparações por squad e ideia usam totais anuais quando falta detalhamento.' : 'Rankings e tabelas comparam totais anuais; forecast e aprovado são anuais.'} {model.monthlyAvailable ? 'Os indicadores gerais seguem o período selecionado.' : `Realizado anual da seleção: ${money(model.annualActual)}.`}</Alert>}
    <main className="immersive-board" ref={containerRef} aria-label={`Painel ${pageLabels[page]}`}><div className="immersive-tab-panel" role="tabpanel" id={`immersive-pages-panel-${page}`} aria-labelledby={`immersive-pages-tab-${page}`}>
      {loading ? <LoadingState label="Atualizando análises…"/> : error || !data || !model ? <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()}/> : <>
        {!model.ideas.length && <Alert color="yellow" className="immersive-no-results">Nenhuma ideia nesta seleção. Ajuste ou limpe os filtros.</Alert>}
        {mounted && <GridLayout key={`${page}-${breakpoint}`} width={width} layout={layouts[page][breakpoint]} gridConfig={{ cols, rowHeight: breakpoint === 'desktop' ? Math.max(26, (boardHeight - 11 * 12 - 16) / 12) : 42, margin: [12, 12], containerPadding: [0, 0] }} dragConfig={{ enabled: editing, handle: '.immersive-drag-handle' }} resizeConfig={{ enabled: editing, handles: ['se'] }} onLayoutChange={layout => { if (editing) setPageLayout(layout) }}>
          {widgetIds[page].map(id => <Paper component="section" key={id} data-widget={id} data-grid-h={layouts[page][breakpoint].find(row => row.i === id)?.h} className={`immersive-widget ${selectedWidget === id && editing ? 'selected' : ''}`}>
            {editing && <button className="immersive-drag-handle" aria-label={`Mover ou redimensionar ${widgetLabels[id]}`} aria-describedby="immersive-keyboard-help" onFocus={() => setSelectedWidget(id)} onKeyDown={event => {
              if (!event.key.startsWith('Arrow')) return
              event.preventDefault()
              setPageLayout(keyboardLayout(layouts[page][breakpoint], id, event.key, event.shiftKey, cols))
            }}><Grip size={15}/><span>{widgetLabels[id]}</span></button>}
            {titles[id] && <div className="immersive-widget-heading"><h2>{titles[id]}</h2><small>{id === 'highcharts-squads' ? 'Planejado × realizado · mensal e acumulado · squads' : id === 'departments' ? `ano completo ${model.year}` : id === 'stages' ? 'LI1 a LI5 · portfólio selecionado' : id.includes('approval') ? 'LI4 + LI5 ÷ total de ideias' : id.includes('table') ? 'Clique no nome para filtrar' : id === 'cumulative' || id === 'monthly' ? periodLabel : `Top 10 · ${hasLegacy ? 'ano completo' : periodLabel}`}</small></div>}
            <div className="immersive-widget-body">{renderWidget(id)}</div>
          </Paper>)}
        </GridLayout>}
      </>}
    </div></main>
    <span id="immersive-keyboard-help" className="sr-only">Use as setas para mover. Use Shift e setas para redimensionar. Aumentos de tamanho exigem espaço livre.</span>
    <nav className="immersive-bottom-nav" aria-label="Páginas do dashboard">
      <span className="immersive-nav-caption">COST REDUCTION PROGRAM</span>
      <Tabs id="immersive-pages" value={page} onChange={value => { if (value && value in pageLabels) { setPage(value as DashboardPageId); setSelectedWidget(null); if (containerRef.current) containerRef.current.scrollTop = 0 } }}><Tabs.List aria-label="Selecionar página">{(Object.keys(pageLabels) as DashboardPageId[]).map(id => {
        const Icon = pageIcons[id]
        return <Tabs.Tab key={id} value={id} leftSection={<Icon size={17}/>}>{pageLabels[id]}</Tabs.Tab>
      })}</Tabs.List></Tabs><span className="immersive-nav-caption">{editing ? 'Editando layout' : 'Análise interativa'}</span>
    </nav>
  </div>
}
