import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUpRight, CalendarDays, Check, CircleDollarSign, Clock3, Layers3, MessageSquare, Paperclip, UserRound, X } from 'lucide-react'
import type { Idea } from '../../types/domain'
import { IDEA_STATUSES } from '../../lib/ideaStatus'
import { formatBRL, formatDate } from '../../lib/utils/formatters'
import './idea-lab-detail.css'

type DetailTab = 'overview' | 'saving' | 'history'
const tabs: { id: DetailTab; label: string }[] = [{ id: 'overview', label: 'Visão geral' }, { id: 'saving', label: 'Saving' }, { id: 'history', label: 'Histórico' }]
const stages = ['Brainstorm', 'Registrada', 'Estimada', 'Aprovada', 'Implementada', 'Rejeitada']
const dateLabel = (value?: string) => value && !Number.isNaN(Date.parse(value)) ? formatDate(value) : 'Não informado'
const amount = (value: number) => Number.isFinite(value) ? value : 0

export function IdeaLabDetail({ idea, squadName, onClose }: { idea: Idea; squadName?: string; onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview')
  const panelRef = useRef<HTMLElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  const reducedMotion = useReducedMotion()
  const id = useId()
  const currentStage = IDEA_STATUSES.indexOf(idea.status)
  const savings = [
    { label: 'Esperado', value: amount(idea.expectedSaving), note: 'Potencial estimado no cadastro', color: '#6a8499' },
    { label: 'Aprovado', value: amount(idea.approvedSaving), note: 'Valor aprovado registrado', color: '#557b91' },
    { label: 'Forecast', value: amount(idea.forecastSaving), note: 'Previsão de saving registrada', color: '#529890' },
    { label: 'Realizado', value: amount(idea.actualSaving), note: 'Resultado real registrado', color: '#087d73' },
  ]
  const savingScale = Math.max(...savings.map((saving) => Math.abs(saving.value)), 1)
  const history = [...idea.history].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))

  useEffect(() => { onCloseRef.current = onClose }, [onClose])
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    const siblings = Array.from(document.body.children).filter((element): element is HTMLElement => element instanceof HTMLElement && element !== overlayRef.current)
    const previousInert = siblings.map((element) => [element, element.inert] as const)
    siblings.forEach((element) => { element.inert = true })
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); return }
      if (event.key !== 'Tab') return
      const focusable = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]') ?? []).filter((element) => !element.closest('[hidden]'))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first) { event.preventDefault(); panelRef.current?.focus(); return }
      if (event.shiftKey && (document.activeElement === first || !panelRef.current?.contains(document.activeElement))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !panelRef.current?.contains(document.activeElement))) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousInert.forEach(([element, inert]) => { element.inert = inert })
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  return createPortal(<motion.div ref={overlayRef} className="ild-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reducedMotion ? 0 : 0.18 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <motion.aside ref={panelRef} className="ild-panel" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} tabIndex={-1} initial={{ x: reducedMotion ? 0 : 48 }} animate={{ x: 0 }} transition={{ duration: reducedMotion ? 0 : 0.28, ease: 'easeOut' }}>
      <header className="ild-header">
        <div className="ild-eyebrow"><span><Layers3 size={14} aria-hidden="true"/> EXPLORAR IDEIA</span><button ref={closeRef} className="ild-close" type="button" aria-label="Fechar detalhes da ideia" onClick={onClose}><X size={21}/></button></div>
        <div className="ild-identity"><span>{idea.mbiId || 'MBI pendente'}</span><span>{idea.type}</span></div>
        <h2 id={`${id}-title`}>{idea.title}</h2>
        <div className="ild-header-meta"><span className="ild-status">{idea.status}</span><span>{squadName || 'Squad não informado'}</span></div>
        <div className="ild-hero-value"><span>Saving esperado</span><strong>{formatBRL(amount(idea.expectedSaving))}</strong><small>Potencial registrado para esta ideia</small></div>
      </header>

      <div className="ild-tabs" role="tablist" aria-label="Detalhes da ideia">{tabs.map((tab, index) => <button key={tab.id} type="button" id={`${id}-tab-${tab.id}`} role="tab" aria-selected={activeTab === tab.id} aria-controls={`${id}-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1} onClick={() => setActiveTab(tab.id)} onKeyDown={(event) => {
        let next = index
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
        else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = tabs.length - 1
        else return
        event.preventDefault()
        setActiveTab(tabs[next].id)
        document.getElementById(`${id}-tab-${tabs[next].id}`)?.focus()
      }}>{tab.label}{tab.id === 'history' && <span aria-hidden="true">{history.length}</span>}</button>)}</div>

      <div className="ild-content">
        <section role="tabpanel" id={`${id}-panel-overview`} aria-labelledby={`${id}-tab-overview`} hidden={activeTab !== 'overview'} tabIndex={0}>
          <div className="ild-section-heading"><h3>Da ideia ao resultado</h3><span>{currentStage >= 0 ? `Estágio LI${currentStage + 1}` : 'Sem etapa ativa'}</span></div>
          <ol className="ild-progress" aria-label="Estágio atual no fluxo de ideias">{stages.map((stage, index) => <li key={stage} className={currentStage === index ? 'ild-stage-current' : ''} aria-current={currentStage === index ? 'step' : undefined}><span className="ild-stage-node">{currentStage === index ? <Check size={14} aria-hidden="true"/> : index + 1}</span><b>LI{index + 1}</b><small>{stage}</small></li>)}</ol>
          <div className="ild-description"><h3>Sobre a ideia</h3><p>{idea.description || 'Esta ideia ainda não possui descrição.'}</p></div>
          <dl className="ild-facts">
            <div><dt><UserRound size={14}/>Responsável</dt><dd>{idea.owner || 'Não informado'}</dd></div>
            <div><dt><Layers3 size={14}/>Departamento</dt><dd>{idea.department || 'Não informado'}</dd></div>
            <div><dt><CalendarDays size={14}/>Implementação planejada</dt><dd>{dateLabel(idea.plannedImplementation)}</dd></div>
            <div><dt><Check size={14}/>Implementação real</dt><dd>{idea.actualImplementation ? dateLabel(idea.actualImplementation) : 'Não registrada'}</dd></div>
            <div><dt>Prioridade</dt><dd>{idea.priority || 'Não informada'}</dd></div>
            <div><dt>Risco</dt><dd>{idea.risk || 'Não informado'}</dd></div>
            <div><dt>Categoria</dt><dd>{idea.category || 'Não informada'}</dd></div>
            <div><dt>Criada por</dt><dd>{idea.creator || 'Não informado'}</dd></div>
          </dl>
          {idea.validation && <div className="ild-validation"><h3>Validação</h3><p>{idea.validation}</p></div>}
          {idea.tags.length > 0 && <div className="ild-tags" aria-label="Tags">{idea.tags.map((tag, index) => <span key={`${tag}-${index}`}>{tag}</span>)}</div>}
          <div className="ild-record-meta"><span><Clock3 size={14}/>Criada em {dateLabel(idea.createdAt)}</span><span><MessageSquare size={14}/>{idea.comments} comentários</span><span><Paperclip size={14}/>{idea.attachments} anexos</span></div>
        </section>

        <section role="tabpanel" id={`${id}-panel-saving`} aria-labelledby={`${id}-tab-saving`} hidden={activeTab !== 'saving'} tabIndex={0}>
          <div className="ild-section-heading"><h3>O valor desta ideia</h3><CircleDollarSign size={19}/></div>
          <p className="ild-section-note">Cada valor representa uma medida diferente. Os valores não devem ser somados.</p>
          <div className="ild-saving-list">{savings.map((saving) => <div className="ild-saving-row" key={saving.label}><div><span>{saving.label}</span><strong>{formatBRL(saving.value)}</strong></div><div className="ild-saving-track" aria-hidden="true"><span style={{ width: `${Math.abs(saving.value) / savingScale * 100}%`, background: saving.color }}/></div><small>{saving.note}</small></div>)}</div>
          <div className="ild-saving-context"><strong>Realizado sobre aprovado</strong><b>{idea.approvedSaving > 0 ? new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(amount(idea.actualSaving) / idea.approvedSaving) : 'Sem base aprovada'}</b><p>{idea.approvedSaving > 0 ? `Diferença entre realizado e aprovado: ${formatBRL(amount(idea.actualSaving) - idea.approvedSaving)}.` : 'Registre um saving aprovado maior que zero para acompanhar esta relação.'}</p></div>
          <p className="ild-footnote">Valores do cadastro da ideia, em reais. Um valor zero indica R$ 0,00 registrado; o cadastro não distingue ausência de estimativa de uma estimativa zerada.</p>
        </section>

        <section role="tabpanel" id={`${id}-panel-history`} aria-labelledby={`${id}-tab-history`} hidden={activeTab !== 'history'} tabIndex={0}>
          <div className="ild-section-heading"><h3>Trajetória da ideia</h3><span>{history.length} registros</span></div>
          <p className="ild-section-note">Movimentações registradas, da mais recente para a mais antiga.</p>
          {history.length ? <ol className="ild-timeline">{history.map((entry) => <li key={entry.id}><span className="ild-timeline-dot" aria-hidden="true"/><div><time dateTime={entry.date}>{dateLabel(entry.date)}</time><h4>{entry.status}</h4>{entry.note && <p>{entry.note}</p>}<small>{entry.author || 'Autor não informado'}</small></div></li>)}</ol> : <div className="ild-empty"><Clock3 size={29}/><h4>Nenhuma movimentação registrada</h4><p>O histórico aparecerá aqui quando houver registros no cadastro.</p></div>}
        </section>
      </div>

      <footer className="ild-footer"><button type="button" onClick={onClose}>Voltar à exploração</button><Link to={`/ideas/${encodeURIComponent(idea.id)}`} onClick={onClose}>Abrir cadastro<ArrowUpRight size={17}/></Link></footer>
    </motion.aside>
  </motion.div>, document.body)
}
