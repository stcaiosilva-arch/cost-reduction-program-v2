import { Can } from '../../components/auth/RoleGuard'
import { useMemo, useRef, useState } from 'react'
import { CDataGrid, type CDataGridColumn, type CDataGridTable } from '@coreui/react-data-grid'
import { useNavigate } from 'react-router-dom'
import { FilePlus2, Filter, UserRound } from 'lucide-react'
import { useAppData } from '../../app/providers/DataProvider'
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/States'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { WheelFilter } from '../../components/ui/WheelFilter'
import { SearchInput, Select } from '../../components/forms/Fields'
import { useDebounce } from '../../hooks/useDebounce'
import { IDEA_STATUSES, isApprovedIdeaStatus } from '../../lib/ideaStatus'
import { formatBRL, formatDate } from '../../lib/utils/formatters'
import type { IdeaStatus, IdeaType } from '../../types/domain'

const statuses: readonly IdeaStatus[] = IDEA_STATUSES
const types: IdeaType[] = ['Package', 'Parts', 'Process']
const typeFilterOptions = [
  { value: 'Todos', label: 'Todos' },
  ...types.map((ideaType) => ({ value: ideaType, label: ideaType })),
] as const
type IdeaStage = 'Todas' | IdeaStatus
const stages: Array<{ label: IdeaStage; statuses?: IdeaStatus[] }> = [
  { label: 'Todas' },
  ...IDEA_STATUSES.map((ideaStatus) => ({ label: ideaStatus, statuses: [ideaStatus] })),
]

export function IdeasPage() {
  const { data, loading, error, reload } = useAppData()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<IdeaStage>('Todas')
  const [status, setStatus] = useState('Todos')
  const [type, setType] = useState('Todos')
  const [squad, setSquad] = useState('Todos')
  const [wheelEnabled, setWheelEnabled] = useState(() => localStorage.getItem('ideas-wheel-filter') !== 'off')
  const [continuous, setContinuous] = useState(() => localStorage.getItem('ideas-table-view') === 'continuous')
  const gridTable = useRef<CDataGridTable | null>(null)
  const gridShell = useRef<HTMLDivElement>(null)
  const toggleTableView = () => {
    const table = gridTable.current
    if (table) {
      if (!continuous) {
        localStorage.setItem('ideas-table-page-size', String(table.state.pagination.pageSize))
      }
      const savedPageSize = Number(localStorage.getItem('ideas-table-page-size'))
      table.setPagination({
        pageIndex: 0,
        pageSize: continuous ? ([10, 20, 50, 100].includes(savedPageSize) ? savedPageSize : 10) : Number.MAX_SAFE_INTEGER,
      })
    }
    const viewport = gridShell.current?.querySelector('.data-grid-viewport')
    if (viewport) viewport.scrollTop = 0
    const next = !continuous
    setContinuous(next)
    localStorage.setItem('ideas-table-view', next ? 'continuous' : 'paginated')
  }
  const debounced = useDebounce(query)
  const toggleWheel = () => setWheelEnabled((enabled) => {
    localStorage.setItem('ideas-wheel-filter', enabled ? 'off' : 'on')
    return !enabled
  })
  const filtered = useMemo(() => data?.ideas.filter((idea) => {
    const matchesText = `${idea.mbiId ?? ''} ${idea.title} ${idea.owner}`.toLowerCase().includes(debounced.toLowerCase())
    const stageStatuses = stages.find((item) => item.label === stage)?.statuses
    return matchesText && (!stageStatuses || stageStatuses.includes(idea.status)) && (status === 'Todos' || idea.status === status) && (type === 'Todos' || idea.type === type) && (squad === 'Todos' || idea.squadId === squad)
  }) ?? [], [data, debounced, stage, status, type, squad])
  const gridItems = useMemo(() => filtered.map((idea) => ({
    ...idea,
    mbi: idea.mbiId ?? 'MBI pendente',
    squad: data?.squads.find((item) => item.id === idea.squadId)?.name ?? 'Sem squad',
  })), [data?.squads, filtered])
  const columns: CDataGridColumn[] = [
    { key: 'title', label: 'Ideia', width: 280, hideable: false, render: (item) => <button type="button" className="core-grid-idea-link" onClick={() => navigate(`/ideas/${String(item.id)}`)}><span>{String(item.title)}</span><small>{String(item.mbi)}</small></button> },
    { key: 'status', label: 'Classificação', width: 190, filterType: 'select', render: (item) => <Badge dot>{String(item.status)}</Badge> },
    { key: 'type', label: 'Tipo', width: 120, filterType: 'select', render: (item) => <Badge tone="gray">{String(item.type)}</Badge> },
    { key: 'squad', label: 'Squad', width: 170, filterType: 'select' },
    { key: 'owner', label: 'Responsável', width: 190, render: (item) => <div className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-sky-50 text-sky-700"><UserRound size={12}/></span><span className="max-w-36 truncate">{String(item.owner)}</span></div> },
    { key: 'expectedSaving', label: 'Saving esperado', width: 160, filterType: 'number', render: (item) => item.expectedSavingKnown===false?'Não informado':formatBRL(Number(item.expectedSaving),true) },
    { key: 'plannedImplementation', label: 'Implementação', width: 150, filterType: 'date', formatter: (value) => formatDate(String(value)) },
  ]
  if (loading) return <LoadingState label="Carregando banco de ideias…"/>
  if (error || !data) return <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()}/>
  return <>
    <PageHeader eyebrow="Banco mestre" title="Monitoramento de ideias" description="Acompanhe responsáveis, estágio, prazos e resultado potencial de cada iniciativa." actions={<><label className="wheel-mode-switch"><span>Roleta</span><input type="checkbox" checked={wheelEnabled} onChange={toggleWheel} aria-label="Ativar filtro em roleta"/><i aria-hidden="true"/></label><Can perform="canCreateIdea"><Button onClick={() => navigate('/ideas/new')}><FilePlus2 size={15}/>Nova ideia</Button></Can></>}/>
    <div className="idea-stage-tabs" role="tablist" aria-label="Estágio das ideias">{stages.map((item) => { const count = item.statuses ? data.ideas.filter((idea) => item.statuses?.includes(idea.status)).length : data.ideas.length; return <button role="tab" aria-selected={stage === item.label} className={stage === item.label ? 'active' : ''} key={item.label} onClick={() => setStage(item.label)}><span>{item.label}</span><b>{count}</b></button> })}</div>
    <div className="stat-strip"><div><span>Total filtrado</span><strong>{filtered.length}</strong></div><div><span>Saving esperado</span><strong>{formatBRL(filtered.reduce((sum, idea) => sum + idea.expectedSaving, 0), true)}</strong></div><div><span>LI4 + LI5</span><strong>{filtered.filter((idea) => isApprovedIdeaStatus(idea.status)).length}</strong></div><div><span>MBI pendente</span><strong>{filtered.filter((idea) => !idea.mbiId).length}</strong></div></div>
    <Card className="ideas-table-card">
      <div className="ideas-table-view-toolbar"><span>Visualização da tabela</span><label className="wheel-mode-switch ideas-table-view-switch"><span>Paginação</span><input type="checkbox" role="switch" checked={continuous} onChange={toggleTableView} aria-label="Rolagem contínua"/><i aria-hidden="true"/><span>Rolagem contínua</span></label></div>
      <div className="toolbar ideas-toolbar"><SearchInput placeholder="Buscar código, título, MBI ou responsável…" value={query} onChange={(event) => setQuery(event.target.value)}/><Select aria-label="Classificação exata" value={status} onChange={(event) => setStatus(event.target.value)}><option>Todos</option>{statuses.map((item) => <option key={item}>{item}</option>)}</Select><Select className={wheelEnabled ? 'type-filter-select wheel-fallback' : 'type-filter-select'} aria-label="Tipo" value={type} onChange={(event) => setType(event.target.value)}><option>Todos</option>{types.map((item) => <option key={item}>{item}</option>)}</Select><Select aria-label="Squad" value={squad} onChange={(event) => setSquad(event.target.value)}><option>Todos</option>{data.squads.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select><Button variant="ghost" onClick={() => { setQuery(''); setStage('Todas'); setStatus('Todos'); setType('Todos'); setSquad('Todos') }}><Filter size={14}/>Limpar</Button></div>
      <div ref={gridShell} className={`core-grid-shell${continuous ? ' ideas-grid-continuous' : ''}`}><CDataGrid tableRef={gridTable} aria-label="Tabela avançada de ideias" columns={columns} items={gridItems} itemKey={(item) => String(item.id)} columnFilters columnMenu columnOrder columnPinning={{ start: ['title'] }} columnSizing columnVisibility rowSelection sorting={{ multiple: true }} pagination={continuous ? false : { pageSize: 10, pageSizeOptions: [10, 20, 50, 100] }} virtualization={continuous} autoRowHeight={continuous} stateKey="crp-ideas-grid" toolbar={{ columns: true, export: { filename: 'ideias.csv' }, search: true }} empty={<EmptyState title="Nenhuma ideia encontrada"/>} labels={{ globalFilterPlaceholder: 'Buscar na tabela…', toolbarColumns: 'Colunas', toolbarExport: 'Exportar CSV', pageSizeLabel: 'Linhas por página', previousPage: 'Página anterior', nextPage: 'Próxima página', selectAllRows: 'Selecionar todas as linhas', selectRow: 'Selecionar linha' }}/></div>
    </Card>
    {wheelEnabled && <aside className="idea-wheel-dock" aria-label="Filtro lateral por tipo"><WheelFilter variant="side" label="Tipo de ideia" value={type} options={typeFilterOptions} onChange={setType}/></aside>}
  </>
}
