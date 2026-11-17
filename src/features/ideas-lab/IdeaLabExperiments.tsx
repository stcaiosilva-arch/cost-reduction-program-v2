import { lazy, Suspense } from 'react'
import { ArrowUpRight, BarChart3, Check, ChevronRight, CircleDollarSign, Layers3, Lightbulb, Orbit, Sparkles, Target, TrendingUp, Users } from 'lucide-react'
import type { Idea, IdeaStatus } from '../../types/domain'
import { IDEA_STATUSES } from '../../lib/ideaStatus'
import { formatBRL } from '../../lib/utils/formatters'
import { BentoGrid, BentoGridItem } from './experimental/aceternity/BentoGrid'
import SpotlightCard from './experimental/react-bits/SpotlightCard'
import { NumberTicker } from './experimental/magic-ui/NumberTicker'
const ModernAnalyticsGrid = lazy(() => import('./experimental/mui/ModernAnalyticsGrid').then((module) => ({ default: module.ModernAnalyticsGrid })))

type Metric = 'expectedSaving' | 'actualSaving' | 'forecastSaving'
type View = 'overview' | 'explore' | 'flow'
type Props = { ideas: Idea[]; filtered: Idea[]; ranked: Idea[]; metric: Metric; metricLabel: string; view: View; stage: IdeaStatus | ''; chooseStage: (stage: IdeaStatus) => void; openIdea: (idea: Idea) => void; squadName: (id: string) => string; setView: (view: View) => void }
const sum = (ideas: Idea[], metric: Metric) => ideas.reduce((total, idea) => total + idea[metric], 0)

function SignalMetric({ label, value, accent, icon: Icon }: { label: string; value: number; accent: string; icon: typeof TrendingUp }) {
  return <SpotlightCard className="ilx-metric" spotlightColor={accent}><span className="ilx-metric-label"><Icon size={15}/> {label}</span><strong style={{ color: accent }}><NumberTicker value={value} delay={.08}/></strong><i className="ilx-metric-spark" aria-hidden="true"/></SpotlightCard>
}

export function InnovationLabLayout({ ideas, filtered, ranked, metric, metricLabel, view, stage, chooseStage, openIdea, squadName, setView }: Props) {
  const max = Math.max(1, ...IDEA_STATUSES.map((status) => filtered.filter((idea) => idea.status === status).length))
  if (view !== 'overview') return null
  return <section className="ilx-innovation" aria-label="Innovation Lab experimental layout">
    <div className="ilx-lab-hero"><div><div className="ilx-kicker"><Orbit size={14}/> LIVE PORTFOLIO / EXPERIMENT 02</div><h2>Signal over noise.</h2><p>Uma superfície de exploração para encontrar o próximo saving antes que ele se perca no fluxo.</p></div><div className="ilx-hero-status"><span/><b><NumberTicker value={filtered.length}/></b><small>ideias visíveis</small></div></div>
    <BentoGrid>
      <BentoGridItem><SignalMetric label="Forecast capturado" value={sum(filtered, 'forecastSaving')} accent="#b9f77b" icon={TrendingUp}/></BentoGridItem>
      <BentoGridItem><SignalMetric label="Saving real" value={sum(filtered, 'actualSaving')} accent="#74ddff" icon={CircleDollarSign}/></BentoGridItem>
      <BentoGridItem><SignalMetric label={`Ideias no radar / ${ideas.length}`} value={filtered.length} accent="#f4c76a" icon={Lightbulb}/></BentoGridItem>
      <BentoGridItem className="ilx-command-slot"><SpotlightCard className="ilx-command-card" spotlightColor="#74ddff"><div className="ilx-command-top"><Sparkles size={16}/><span>OPPORTUNITY MAP</span><span className="ilx-command-live">SYNCED</span></div><div className="ilx-command-total">{formatBRL(sum(ranked.slice(0, 5), metric), true)}</div><p>potencial concentrado nas 5 maiores oportunidades em {metricLabel.toLowerCase()}</p><div className="ilx-bars">{ranked.slice(0, 5).map((idea, index) => <button key={idea.id} onClick={() => openIdea(idea)} title={idea.title}><i style={{ height: `${Math.max(12, (idea[metric] / Math.max(1, ranked[0]?.[metric] ?? 1)) * 100)}%` }}/><span>{index + 1}</span></button>)}</div></SpotlightCard></BentoGridItem>
      <BentoGridItem className="ilx-pipeline-slot"><article className="ilx-pipeline-card"><div className="ilx-card-heading"><span><Layers3 size={15}/> PIPELINE VECTOR</span><button onClick={() => setView('flow')}>Abrir fluxo <ArrowUpRight size={14}/></button></div><div className="ilx-pipeline-track">{IDEA_STATUSES.map((status, index) => { const count = filtered.filter((idea) => idea.status === status).length; return <button key={status} className={stage === status ? 'active' : ''} onClick={() => chooseStage(status)}><span className="ilx-pipeline-node">LI{index + 1}</span><i style={{ width: `${Math.max(5, count / max * 100)}%` }}/><b>{count}</b><small>{status.replace(/ \(LI\d\)/, '')}</small></button> })}</div></article></BentoGridItem>
      <BentoGridItem className="ilx-ranking-slot"><SpotlightCard className="ilx-ranking-card" spotlightColor="#f4c76a"><div className="ilx-card-heading"><span><Target size={15}/> HIGH IMPACT SIGNALS</span><span>{metricLabel}</span></div>{ranked.slice(0, 4).map((idea, index) => <button className="ilx-signal" key={idea.id} onClick={() => openIdea(idea)}><b>{String(index + 1).padStart(2, '0')}</b><span><strong>{idea.title}</strong><small>{squadName(idea.squadId)} · {idea.status}</small></span><em>{formatBRL(idea[metric], true)}</em><ChevronRight size={14}/></button>)}</SpotlightCard></BentoGridItem>
    </BentoGrid>
  </section>
}

export function ModernAnalyticsLayout({ ideas, filtered, ranked, metric, metricLabel, view, stage, chooseStage, openIdea, squadName, setView }: Props) {
  if (view !== 'overview') return null
  return <section className="ila-modern" aria-label="Modern Analytics experimental layout">
    <header className="ila-editorial-head"><div><span>IDEA LAB / PORTFOLIO REVIEW</span><h2>Decisions, made legible.</h2></div><div className="ila-editorial-meta"><b><NumberTicker value={filtered.length}/></b><small>of {ideas.length} ideas<br/>in current scope</small></div></header>
    <div className="ila-metric-rail"><div><span>Forecast</span><strong>{formatBRL(sum(filtered, 'forecastSaving'), true)}</strong></div><div><span>Actual saving</span><strong>{formatBRL(sum(filtered, 'actualSaving'), true)}</strong></div><div><span>Implemented</span><strong><NumberTicker value={filtered.filter((idea) => idea.status === 'Implementadas (LI5)').length}/><small> ideas</small></strong></div><div><span>Reading mode</span><strong className="ila-mode"><BarChart3 size={16}/> {metricLabel}</strong></div></div>
    <div className="ila-analysis-grid"><article className="ila-stage-table"><div className="ila-section-line"><span>STAGE DISTRIBUTION</span><button onClick={() => setView('flow')}>View process <ArrowUpRight size={14}/></button></div>{IDEA_STATUSES.map((status, index) => { const current = filtered.filter((idea) => idea.status === status); return <button key={status} className={stage === status ? 'active' : ''} onClick={() => chooseStage(status)}><span className="ila-stage-id">LI{index + 1}</span><span className="ila-stage-name">{status.replace(/ \(LI\d\)/, '')}</span><span className="ila-stage-count">{current.length}</span><span className="ila-stage-value">{formatBRL(sum(current, metric), true)}</span><i><b style={{ width: `${Math.min(100, current.length / Math.max(1, filtered.length) * 100)}%` }}/></i></button> })}</article><article className="ila-opportunity-table" data-component-source="mui-x:data-grid"><div className="ila-section-line"><span>OPPORTUNITY REGISTER</span><span>{metricLabel.toUpperCase()}</span></div><Suspense fallback={<div className="ila-grid-loading">Carregando registro analítico…</div>}><ModernAnalyticsGrid ideas={ranked} metric={metric} metricLabel={metricLabel} squadName={squadName} openIdea={openIdea}/></Suspense></article></div>
    <footer className="ila-foot"><Users size={14}/><span>All values use the same authorized data scope.</span><span className="ila-foot-spacer"/><Check size={14}/> Synced with current filters</footer>
  </section>
}
