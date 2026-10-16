import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CDataGrid, type CDataGridColumn } from '@coreui/react-data-grid'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CalendarCheck2, Download, LockKeyhole, Plus, RotateCcw, TrendingUp } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { StepWizard } from '../../components/ui/StepWizard'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { formatBRL, formatDate } from '../../lib/utils/formatters'
import { accumulateMce, previousMonth, savingPerCar, summarizeMce } from '../../lib/mce/calculations'
import { exportMceWorkbook } from '../../lib/mce/workbook'
import type { MceConfiguration, MceState } from '../../types/mce'
import type { Idea } from '../../types/domain'
import { MceClosingWizard, MceConfigurationWizard } from './MceWizards'
import { monthLabel } from '../../lib/mce/format'
import { useMce } from './useMce'
import './mce.css'

const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const money = (value: unknown) =>
  value === null || value === undefined ? '—' : formatBRL(Number(value))
const labels = {
  globalFilterPlaceholder: 'Buscar ideia ou MBI…',
  globalFilterLabel: 'Buscar na matriz MCE',
  toolbarColumns: 'Colunas',
  toolbarExport: 'Exportar CSV',
  pageSizeLabel: 'Linhas por página',
  previousPage: 'Página anterior',
  nextPage: 'Próxima página',
  firstPage: 'Primeira página',
  lastPage: 'Última página',
  selectAllRows: 'Selecionar todas as linhas',
  selectRow: 'Selecionar linha',
  sortAscending: 'Ordem crescente',
  sortDescending: 'Ordem decrescente',
  hideColumn: 'Ocultar coluna',
  pinStart: 'Fixar à esquerda',
  pinEnd: 'Fixar à direita',
  unpin: 'Desafixar',
  filterAction: 'Filtrar',
  applyFilter: 'Aplicar',
  clearFilter: 'Limpar',
  toolbarPrint: 'Imprimir',
}

const configurationForIdea = (idea: Idea): MceConfiguration => ({
  ideaId: idea.id,
  method: 'volume',
  annualSaving: 0,
  annualVolume: null,
  epiDate: idea.actualImplementation ?? '',
  bpYear: new Date().getFullYear(),
  monthlyVolumes: Array(12).fill(0),
  monthlyValues: Array(12).fill(0),
  mismatchReason: '',
  notes: '',
})

export default function McePage() {
  const { data, loading: appLoading, error: appError } = useAppData()
  const mce = useMce()
  const tab = useLocation().pathname.split('/')[2] ?? 'forecast'
  const [year, setYear] = useState(new Date().getFullYear())
  const [month, setMonth] = useState(previousMonth())
  const [squad, setSquad] = useState(''),
    [type, setType] = useState(''),
    [method, setMethod] = useState('')
  const [view, setView] = useState('plan')
  const [chartPeriod, setChartPeriod] = useState('monthly')
  const [configure, setConfigure] = useState<MceConfiguration | 'new' | null>(null)
  const [closing, setClosing] = useState(false),
    [detail, setDetail] = useState<string | null>(null),
    [reopening, setReopening] = useState(false),
    [exporting, setExporting] = useState(false)
  const ideas = useMemo(
    () =>
      data?.ideas.filter(
        (i) =>
          (!squad || i.squadId === squad) &&
          (!type || i.type === type) &&
          (!method || mce.state.configurations.find((c) => c.ideaId === i.id)?.method === method),
      ) ?? [],
    [data, squad, type, method, mce.state.configurations],
  )
  const ids = new Set(ideas.map((i) => i.id))
  const filtered: MceState = {
    ...mce.state,
    configurations: mce.state.configurations.filter((c) => ids.has(c.ideaId)),
    forecasts: mce.state.forecasts.filter((f) => ids.has(f.ideaId)),
    actuals: mce.state.actuals.filter((a) => ids.has(a.ideaId)),
  }
  const summary = summarizeMce(filtered, year)
  const chartSummary = chartPeriod === 'cumulative' ? accumulateMce(summary) : summary
  const configIndex = new Map(filtered.configurations.map((c) => [c.ideaId, c]))
  const forecastIndex = new Map(filtered.forecasts.map((f) => [`${f.ideaId}|${f.month}`, f]))
  const actualIndex = new Map(filtered.actuals.map((a) => [`${a.ideaId}|${a.month}`, a]))
  const rows = ideas.map((idea) => {
    const config = configIndex.get(idea.id)
    const byMonth: Record<string, number | null> = {}
    for (let i = 0; i < 12; i++) {
      const key = `${view === 'carry' ? year + 1 : year}-${String(i + 1).padStart(2, '0')}-01`
      const f = forecastIndex.get(`${idea.id}|${key}`)
      const a = actualIndex.get(`${idea.id}|${key}`)
      byMonth[`m${i}`] =
        view === 'actual'
          ? (a?.actual ?? null)
          : view === 'variance'
            ? a && f
              ? a.actual - f.planned
              : null
            : view === 'volume'
              ? (f?.plannedVolume ?? null)
              : view === 'carry'
                ? (f?.carryOver ?? null)
                : (f?.planned ?? null)
    }
    return {
      id: idea.id,
      title: idea.title,
      mbi: idea.mbiId ?? 'MBI pendente',
      method: config
        ? config.method === 'volume'
          ? 'Por volume'
          : 'Valor direto'
        : 'Não configurada',
      annual: config?.annualSaving ?? null,
      annualVolume: config?.annualVolume ?? null,
      rate:
        config?.method === 'volume' && config.annualVolume
          ? savingPerCar(config.annualSaving, config.annualVolume)
          : null,
      epi: config?.epiDate ?? idea.actualImplementation ?? '',
      ...byMonth,
      total: Object.values(byMonth).some((v) => v !== null)
        ? Object.values(byMonth).reduce<number>((s, v) => s + (v ?? 0), 0)
        : null,
    }
  })
  const columns: CDataGridColumn[] = [
    {
      key: 'title',
      label: 'Ideia',
      width: 270,
      hideable: false,
      render: (r) => (
        <button className="mce-row-link" onClick={() => setDetail(String(r.id))}>
          <b>{String(r.title)}</b>
          <small>{String(r.mbi)}</small>
        </button>
      ),
    },
    { key: 'mbi', label: 'MBI', width: 160 },
    { key: 'method', label: 'Método', width: 135, filterType: 'select' },
    {
      key: 'annual',
      label: 'Annual Saving MCE',
      width: 170,
      filterType: 'number',
      formatter: money,
    },
    { key: 'annualVolume', label: 'Volume anual BP', width: 145, filterType: 'number' },
    {
      key: 'rate',
      label: 'R$/carro',
      width: 130,
      formatter: (v) =>
        v === null
          ? '—'
          : Number(v).toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 6,
            }),
    },
    {
      key: 'epi',
      label: 'EPI Date',
      width: 140,
      formatter: (v) => (v ? formatDate(String(v)) : 'Pendente'),
    },
    ...names.map((name, index): CDataGridColumn => ({
      key: `m${index}`,
      label: `${name}/${view === 'carry' ? year + 1 : year}`,
      width: 135,
      filterType: 'number',
      formatter:
        view === 'volume' ? (v) => (v === null ? '—' : Number(v).toLocaleString('pt-BR')) : money,
    })),
    {
      key: 'total',
      label: 'Total exibido',
      width: 155,
      formatter: view === 'volume' ? (v) => (v === null ? '—' : String(v)) : money,
    },
  ]
  const closure = mce.state.closures.find((c) => c.month === month)
  const eligible = mce.state.forecasts.filter((f) => f.month === month)
  const monthActuals = mce.state.actuals.filter((a) => a.month === month)
  const pending = eligible.filter((f) => !monthActuals.some((a) => a.ideaId === f.ideaId)).length
  const legacyPending = eligible.filter((f) => !f.basis).length
  const ytdEnd =
    year < new Date().getFullYear()
      ? 12
      : year === new Date().getFullYear()
        ? new Date().getMonth() + 1
        : 0
  const closedMonths = new Set(
    filtered.closures.filter((c) => c.status === 'closed').map((c) => c.month),
  )
  const closedYtd = summary.slice(0, ytdEnd).filter((s) => closedMonths.has(s.month))
  const planned = closedYtd.reduce((s, r) => s + r.planned, 0),
    actual = closedYtd.reduce((s, r) => s + (r.actual ?? 0), 0)
  const carry = filtered.forecasts
    .filter((f) => f.month.startsWith(`${year + 1}-`))
    .reduce((s, f) => s + f.carryOver, 0)
  const exportFile = async () => {
    setExporting(true)
    try {
      await exportMceWorkbook(filtered, ideas, year)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setExporting(false)
    }
  }
  if (appLoading || mce.loading) return <LoadingState label="Carregando fechamento MCE…" />
  if (!data || appError)
    return <ErrorState message={appError ?? 'Dados do programa indisponíveis.'} />
  return (
    <div className="mce-workspace">
      <PageHeader
        eyebrow="Manufacturing Competitiveness Enhancement"
        title={
          tab === 'actual'
            ? 'MCE · Fechamento mensal'
            : tab === 'analysis'
              ? 'MCE · Planejado × Real'
              : 'MCE · Business Plan'
        }
        description="Da base anual ao resultado mensal, com EPI e carry over."
        actions={
          <>
            <Button variant="secondary" disabled={exporting} onClick={() => void exportFile()}>
              <Download size={15} />
              {exporting ? 'Exportando…' : 'Exportar Excel'}
            </Button>
            {mce.manager && (
              <Button disabled={Boolean(mce.error)} onClick={() => setConfigure('new')}>
                <Plus size={15} />
                Configurar ideia
              </Button>
            )}
          </>
        }
      />
      <nav className="mce-nav" aria-label="Páginas MCE">
        {[
          ['forecast', 'Business Plan'],
          ['actual', 'Fechar mês'],
          ['analysis', 'Análise'],
        ].map(([route, label]) => (
          <Link key={route} to={`/mce/${route}`} aria-current={tab === route ? 'page' : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {mce.error ? (
        <ErrorState
          message={`Não foi possível carregar o MCE: ${mce.error}`}
          retry={() => void mce.reload()}
        />
      ) : (
        <>
          <div className="mce-filters">
            <label>
              Ano
              <input
                type="number"
                aria-label="Ano MCE"
                min="1900"
                max="2200"
                value={year}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (v >= 1900 && v <= 2200) setYear(v)
                }}
              />
            </label>
            <label>
              Squad
              <select value={squad} onChange={(e) => setSquad(e.target.value)}>
                <option value="">Todos</option>
                {data.squads.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tipo
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Todos</option>
                {['Package', 'Parts', 'Process'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Método
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">Todos</option>
                <option value="volume">Por volume</option>
                <option value="direct">Valor direto</option>
              </select>
            </label>
            <button onClick={() => void mce.reload()}>
              <RotateCcw size={14} />
              Atualizar
            </button>
          </div>
          {!mce.manager && (
            <p className="mce-note">
              Modo consulta. Os responsáveis de Production Control e administradores gerenciam os
              fechamentos.
            </p>
          )}
          {tab === 'forecast' && (
            <>
              <div className="mce-kpis">
                <Metric
                  label={`PLAN ${year}`}
                  value={formatBRL(summary.reduce((s, r) => s + r.planned, 0))}
                />
                <Metric
                  label="Ideias configuradas"
                  value={String(filtered.configurations.length)}
                />
                <Metric label={`Carry over → ${year + 1}`} value={formatBRL(carry)} />
                <Metric
                  label="A configurar"
                  value={String(
                    ideas.filter((i) => !filtered.configurations.some((c) => c.ideaId === i.id))
                      .length,
                  )}
                />
              </div>
              <section className="mce-surface">
                <div className="mce-section-title">
                  <div>
                    <h2>Plano por ideia e competência</h2>
                    <p>
                      EPI até dia 10 inclui o mês; depois do dia 10 inicia no seguinte. Janela de 13
                      meses cheios.
                    </p>
                  </div>
                  <label>
                    Exibir
                    <select
                      aria-label="Visão da matriz"
                      value={view}
                      onChange={(e) => setView(e.target.value)}
                    >
                      <option value="plan">PLAN</option>
                      <option value="actual">REAL</option>
                      <option value="variance">Variação</option>
                      <option value="volume">Volume BP</option>
                      <option value="carry">Carry over do próximo ano</option>
                    </select>
                  </label>
                </div>
                <CDataGrid
                  key={`${view}:${year}`}
                  columns={columns}
                  items={rows}
                  itemKey={(r) => String(r.id)}
                  columnFilters
                  columnMenu
                  columnOrder
                  columnSizing
                  columnPinning={{ start: ['title'] }}
                  columnVisibility={{ mbi: false, annualVolume: false, rate: false }}
                  pagination={{ pageSize: 20, pageSizeOptions: [10, 20, 50, 100] }}
                  toolbar={{ columns: true, search: true }}
                  labels={labels}
                  empty="Nenhuma ideia corresponde aos filtros."
                />
                <p className="mce-note">
                  “—” indica ausência de lançamento. Carry over é uma parte do PLAN do ano seguinte
                  e não deve ser somado novamente ao plano daquela competência.
                </p>
              </section>
            </>
          )}
          {tab === 'actual' && (
            <>
              <section className="mce-close-hero">
                <div>
                  <span>COMPETÊNCIA</span>
                  <input
                    aria-label="Competência do fechamento"
                    type="month"
                    value={month.slice(0, 7)}
                    onChange={(e) => {
                      if (/^\d{4}-\d{2}$/.test(e.target.value)) setMonth(`${e.target.value}-01`)
                    }}
                  />
                  <p>
                    {closure?.status === 'closed'
                      ? `Fechado por ${closure.closedBy} · ${closure.closedAt ? new Date(closure.closedAt).toLocaleString('pt-BR') : ''}`
                      : 'Em preparação · rascunhos podem ser retomados'}
                  </p>
                </div>
                {mce.manager &&
                  (closure?.status === 'closed' ? (
                    <Button variant="secondary" onClick={() => setReopening(true)}>
                      <LockKeyhole size={16} />
                      Reabrir com justificativa
                    </Button>
                  ) : (
                    <Button disabled={!eligible.length || legacyPending > 0} onClick={() => setClosing(true)}>
                      <CalendarCheck2 size={16} />
                      Iniciar / retomar fechamento
                    </Button>
                  ))}
              </section>
              <div className="mce-kpis">
                <Metric label="Ideias da competência" value={String(eligible.length)} />
                <Metric label="Apuradas" value={String(eligible.length - pending)} />
                <Metric label="Pendentes" value={String(pending)} />
                <Metric
                  label="Status"
                  value={closure?.status === 'closed' ? 'Fechado' : 'Rascunho'}
                />
              </div>
              <p className="mce-note">
                O assistente fecha todas as ideias elegíveis da competência, independentemente dos
                filtros de consulta.
              </p>
              {legacyPending > 0 && <p className="mce-note" role="status">Há {legacyPending} ideia(s) com PLAN legado nesta competência. Configure a base MCE dessas ideias antes de fechar; nenhum volume será inventado para os registros históricos.</p>}
              <section className="mce-surface">
                <div className="mce-table-scroll">
                  <table className="mce-table">
                    <thead>
                      <tr>
                        <th>Ideia / MBI</th>
                        <th>Volume BP</th>
                        <th>Volume real</th>
                        <th>PLAN</th>
                        <th>REAL</th>
                        <th>Variação</th>
                        <th>Apuração</th>
                      </tr>
                    </thead>
                    <tbody>
                      {eligible
                        .filter((f) => ids.has(f.ideaId))
                        .map((f) => {
                          const i = data.ideas.find((i) => i.id === f.ideaId),
                            a = monthActuals.find((a) => a.ideaId === f.ideaId)
                          return (
                            <tr key={f.ideaId}>
                              <td>
                                <button
                                  className="mce-row-link"
                                  onClick={() => setDetail(f.ideaId)}
                                >
                                  <b>{i?.title ?? f.ideaId}</b>
                                  <small>{i?.mbiId ?? 'MBI pendente'}</small>
                                </button>
                              </td>
                              <td>{f.method === 'volume' ? f.plannedVolume : '—'}</td>
                              <td>{f.method === 'volume' ? (a?.volume ?? '—') : '—'}</td>
                              <td>{money(f.planned)}</td>
                              <td>{money(a?.actual)}</td>
                              <td>{a ? money(a.actual - f.planned) : '—'}</td>
                              <td>
                                <span className={`mce-status ${a ? 'done' : ''}`}>
                                  {a
                                    ? a.overrideValue !== null
                                      ? 'Ajuste justificado'
                                      : a.resolution === 'not_applicable'
                                        ? 'Não aplicável'
                                        : a.resolution === 'no_production'
                                          ? 'Sem produção'
                                          : 'Apurada'
                                    : 'Pendente'}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                    </tbody>
                  </table>
                </div>
                {!eligible.length && (
                  <p className="mce-empty">
                    Não há previsões nesta competência. Configure as ideias no Business Plan.
                  </p>
                )}
              </section>
              <section className="mce-surface">
                <h2>Histórico da competência</h2>
                <EventList state={mce.state} month={month} />
              </section>
            </>
          )}
          {tab === 'analysis' && (
            <>
              <div className="mce-kpis">
                <Metric label="PLAN nas competências fechadas YTD" value={formatBRL(planned)} />
                <Metric label="REAL nas competências fechadas YTD" value={formatBRL(actual)} />
                <Metric label="Variação" value={formatBRL(actual - planned)} />
                <Metric
                  label="Aderência"
                  value={
                    planned > 0 ? `${((actual / planned) * 100).toFixed(1)}%` : 'Sem base positiva'
                  }
                />
              </div>
              <section className="mce-surface">
                <div className="mce-section-title"><h2>
                  <TrendingUp size={18} /> Evolução {chartPeriod === 'cumulative' ? 'acumulada' : 'mensal'} · {year}
                </h2><label>Período do gráfico<select value={chartPeriod} onChange={e => setChartPeriod(e.target.value)}><option value="monthly">Mensal</option><option value="cumulative">Acumulado no ano</option></select></label></div>
                <p className="mce-note">
                  O gráfico inclui rascunhos completos; os indicadores acima usam somente
                  competências fechadas. Meses com apuração incompleta aparecem sem REAL.
                </p>
                <div className="mce-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={chartSummary.map((r) => ({ ...r, label: monthLabel(r.month) }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" />
                      <YAxis
                        tickFormatter={(v) =>
                          Number(v).toLocaleString('pt-BR', { notation: 'compact' })
                        }
                      />
                      <Tooltip formatter={(v) => money(v)} />
                      <Legend />
                      <Bar dataKey="actual" name="REAL" fill="#087d73" radius={[4, 4, 0, 0]} />
                      <Line
                        type="monotone"
                        dataKey="planned"
                        name="PLAN"
                        stroke="#0066b3"
                        strokeWidth={2}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </section>
              <section className="mce-surface">
                <h2>Maiores desvios · competências fechadas</h2>
                <div className="mce-table-scroll">
                  <table className="mce-table">
                    <thead>
                      <tr>
                        <th>Ideia</th>
                        <th>PLAN</th>
                        <th>REAL</th>
                        <th>Variação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ideas
                        .map((i) => {
                          const f = filtered.forecasts.filter(
                            (f) =>
                              f.ideaId === i.id &&
                              f.month.startsWith(`${year}-`) &&
                              closedMonths.has(f.month),
                          )
                          const a = filtered.actuals.filter(
                            (a) =>
                              a.ideaId === i.id &&
                              a.month.startsWith(`${year}-`) &&
                              closedMonths.has(a.month),
                          )
                          const p = f.reduce((s, f) => s + f.planned, 0),
                            r = a.reduce((s, a) => s + a.actual, 0)
                          return { i, p, r, delta: r - p }
                        })
                        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
                        .slice(0, 20)
                        .map(({ i, p, r, delta }) => (
                          <tr key={i.id}>
                            <td>
                              <button className="mce-row-link" onClick={() => setDetail(i.id)}>
                                {i.title}
                              </button>
                            </td>
                            <td>{money(p)}</td>
                            <td>{money(r)}</td>
                            <td className={delta < 0 ? 'mce-negative' : ''}>{money(delta)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}
      {configure && mce.manager && (
        <MceConfigurationWizard
          ideas={data.ideas}
          initial={configure === 'new' ? undefined : configure}
          actorKey={mce.actorKey}
          onSave={mce.configure}
          onClose={() => setConfigure(null)}
        />
      )}
      {closing && mce.manager && (
        <MceClosingWizard
          month={month}
          ideas={data.ideas}
          state={mce.state}
          actorKey={mce.actorKey}
          onSave={mce.saveMonth}
          onClose={() => setClosing(false)}
        />
      )}
      {detail && (
        <MceDetail
          idea={data.ideas.find((i) => i.id === detail)}
          ideaId={detail}
          state={mce.state}
          canEdit={mce.manager}
          onClose={() => setDetail(null)}
          onConfigure={(c) => {
            const selected = data.ideas.find((i) => i.id === detail)
            setDetail(null)
            setConfigure(c ?? (selected ? configurationForIdea(selected) : 'new'))
          }}
        />
      )}
      {reopening && (
        <Reopen
          month={month}
          onClose={() => setReopening(false)}
          onSave={(reason) => mce.reopen(month, reason, closure?.revision ?? 0)}
        />
      )}
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
function EventList({ state, month, ideaId }: { state: MceState; month?: string; ideaId?: string }) {
  const events = state.events.filter(
    (e) =>
      (!month || e.month === month) &&
      (!ideaId ||
        e.ideaId === ideaId ||
        Boolean(
          !e.ideaId && e.month && state.forecasts.some((f) => f.ideaId === ideaId && f.month === e.month),
        )),
  )
  const actions: Record<string, string> = {
    configuration_saved: 'Configuração atualizada',
    month_closed: 'Competência fechada',
    month_saved: 'Rascunho salvo',
    month_reopened: 'Competência reaberta',
    imported: 'Valores importados',
    saving_forecasts_insert: 'PLAN registrado',
    saving_forecasts_update: 'PLAN revisado',
    saving_forecasts_delete: 'PLAN substituído',
    saving_actuals_insert: 'REAL registrado',
    saving_actuals_update: 'REAL revisado',
    saving_actuals_delete: 'REAL substituído',
  }
  return events.length ? (
    <ol className="mce-events">
      {events.map((e) => (
        <li key={e.id}>
          <strong>{actions[e.action] ?? e.action}</strong>
          <span>
            {e.actor} · {new Date(e.at).toLocaleString('pt-BR')}
          </span>
          {e.reason && <p>{e.reason}</p>}
          {e.payload && <details><summary>Ver alterações registradas</summary><pre>{JSON.stringify(e.payload, null, 2)}</pre></details>}
        </li>
      ))}
    </ol>
  ) : (
    <p className="mce-note">Nenhum evento registrado.</p>
  )
}
function MceDetail({
  idea,
  ideaId,
  state,
  canEdit,
  onClose,
  onConfigure,
}: {
  idea?: Idea
  ideaId: string
  state: MceState
  canEdit: boolean
  onClose: () => void
  onConfigure: (c?: MceConfiguration) => void
}) {
  const c = state.configurations.find((c) => c.ideaId === ideaId),
    rows = state.forecasts
      .filter((f) => f.ideaId === ideaId)
      .sort((a, b) => a.month.localeCompare(b.month))
  return (
    <StepWizard
      title={idea?.title ?? 'Detalhes MCE'}
      subtitle={idea?.mbiId ?? 'MBI pendente'}
      steps={[{ label: 'Memória de cálculo' }]}
      step={0}
      onBack={onClose}
      onNext={onClose}
      nextLabel="Concluir"
      onClose={onClose}
    >
      <div className="mce-detail">
        <p>
          {c
            ? `Método: ${c.method === 'volume' ? 'por volume' : 'valor mensal direto'} · Annual Saving MCE ${formatBRL(c.annualSaving)} · EPI ${formatDate(c.epiDate)}`
            : 'Ideia ainda não configurada para o MCE.'}
        </p>
        {canEdit && <Button onClick={() => onConfigure(c)}>Configurar / revisar BP</Button>}
        <div className="mce-table-scroll">
          <table className="mce-table">
            <thead>
              <tr>
                <th>Mês</th>
                <th>BP</th>
                <th>Volume real</th>
                <th>R$/carro</th>
                <th>PLAN</th>
                <th>REAL</th>
                <th>Variação</th>
                <th>Carry over</th>
                <th>Base</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const a = state.actuals.find((a) => a.ideaId === ideaId && a.month === f.month)
                return (
                  <tr key={f.month}>
                    <td>{monthLabel(f.month)}</td>
                    <td>{f.method === 'volume' ? f.plannedVolume : '—'}</td>
                    <td>{f.method === 'volume' ? a?.volume ?? '—' : '—'}</td>
                    <td>{f.savingPerUnit.toLocaleString('pt-BR', { maximumFractionDigits: 6 })}</td>
                    <td>{money(f.planned)}</td>
                    <td>{money(a?.actual)}</td>
                    <td>{a ? money(a.actual - f.planned) : '—'}</td>
                    <td>{money(f.carryOver)}</td>
                    <td>
                      <details>
                        <summary>Ver cálculo</summary>
                        <p>
                          Annual: {money(f.basis?.annualSaving)} · BP anual:{' '}
                          {f.basis?.annualVolume ?? '—'} · EPI: {f.basis?.epiDate ?? 'Legado'}
                        </p>
                        <p>
                          {a?.reason} {a?.notes}
                        </p>
                      </details>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <details>
          <summary>Total opcional da janela</summary>
          {money(rows.reduce((s, f) => s + f.planned, 0))}
        </details>
        <h3>Histórico</h3>
        <EventList state={state} ideaId={ideaId} />
      </div>
    </StepWizard>
  )
}
function Reopen({
  month,
  onSave,
  onClose,
}: {
  month: string
  onSave: (reason: string) => Promise<void>
  onClose: () => void
}) {
  const [reason, setReason] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  return (
    <StepWizard
      title={`Reabrir ${monthLabel(month)}`}
      steps={[{ label: 'Justificativa' }]}
      step={0}
      onBack={onClose}
      onClose={onClose}
      nextLabel="Reabrir competência"
      nextDisabled={!reason.trim()}
      busy={busy}
      error={error}
      onNext={async () => {
        setBusy(true)
        try {
          await onSave(reason)
          onClose()
        } catch (e) {
          setError((e as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <label className="mw-field">
        Motivo da reabertura
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <p>O evento será registrado e os valores poderão ser revisados antes de fechar novamente.</p>
    </StepWizard>
  )
}
