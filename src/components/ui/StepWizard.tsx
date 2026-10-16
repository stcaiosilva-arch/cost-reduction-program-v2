import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Expand, Minimize2, X } from 'lucide-react'
import './step-wizard.css'

export interface WizardStep { label: string; description?: string; optional?: boolean }

export function StepWizard({ title, subtitle, steps, step, children, onStep, onBack, onNext, onClose, nextLabel = 'Continuar', nextDisabled, busy, canSkip, onSkip, error, fullscreen: initialFullscreen = false }: {
  title: string; subtitle?: string; steps: WizardStep[]; step: number; children: ReactNode
  onStep?: (step: number) => void; onBack: () => void; onNext: () => void; onClose: () => void
  nextLabel?: string; nextDisabled?: boolean; busy?: boolean; canSkip?: boolean; onSkip?: () => void
  error?: string; fullscreen?: boolean
}) {
  const id = useId(), panelRef = useRef<HTMLDivElement>(null), contentRef = useRef<HTMLElement>(null), overlayRef = useRef<HTMLDivElement>(null), closeRef = useRef<HTMLButtonElement>(null), errorRef = useRef<HTMLDivElement>(null)
  const closeCallback = useRef(onClose)
  const busyRef = useRef(busy)
  const [fullscreen, setFullscreen] = useState(initialFullscreen)
  useEffect(() => { closeCallback.current = onClose }, [onClose])
  useEffect(() => { busyRef.current = busy }, [busy])
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    const siblings = Array.from(document.body.children).filter((element): element is HTMLElement => element instanceof HTMLElement && element !== overlayRef.current)
    const inert = siblings.map((element) => [element, element.inert] as const)
    siblings.forEach((element) => { element.inert = true })
    document.body.style.overflow = 'hidden'; closeRef.current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); if (!busyRef.current) closeCallback.current(); return }
      if (event.key !== 'Tab') return
      const items = [...(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]') ?? [])].filter((item) => item.offsetParent !== null)
      if (!items.length) { event.preventDefault(); panelRef.current?.focus(); return }
      const first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); document.body.style.overflow = overflow; inert.forEach(([element, value]) => { element.inert = value }); previous?.focus() }
  }, [])
  useEffect(() => { if (error) errorRef.current?.focus() }, [error])
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const target = contentRef.current?.querySelector<HTMLElement>('input:not([disabled]):not([type="hidden"]):not([type="file"]),select:not([disabled]),textarea:not([disabled]),button[data-step-focus]:not([disabled])')
      target?.focus()
      if (target instanceof HTMLInputElement && ['number','text'].includes(target.type)) target.select()
    })
    return () => cancelAnimationFrame(frame)
  }, [step])
  const requestClose = () => { if (!busy) onClose() }
  return createPortal(<div ref={overlayRef} className="sw-overlay" onMouseDown={(event) => event.target === event.currentTarget && requestClose()}>
    <div ref={panelRef} className={`sw-panel ${fullscreen ? 'fullscreen' : ''}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={subtitle ? `${id}-subtitle` : undefined} tabIndex={-1}>
      <header className="sw-header"><div><span>ASSISTENTE MCE</span><h2 id={`${id}-title`}>{title}</h2>{subtitle && <p id={`${id}-subtitle`}>{subtitle}</p>}</div><div className="sw-window-actions"><button type="button" aria-pressed={fullscreen} aria-label={fullscreen ? 'Sair da tela cheia' : 'Abrir em tela cheia'} onClick={() => setFullscreen((value) => !value)}>{fullscreen ? <Minimize2/> : <Expand/>}</button><button ref={closeRef} type="button" aria-label="Fechar assistente" disabled={busy} onClick={requestClose}><X/></button></div></header>
      <nav className="sw-steps" aria-label="Etapas do assistente"><ol>{steps.map((item, index) => <li key={item.label}><button type="button" disabled={!onStep || busy} aria-current={index === step ? 'step' : undefined} onClick={() => onStep?.(index)}><b>{index + 1}</b><span>{item.label}{item.optional && <small>Opcional</small>}</span></button></li>)}</ol></nav>
      <main ref={contentRef} className="sw-content" aria-live="polite">{children}</main>
      {error && <div ref={errorRef} className="sw-error" role="alert" tabIndex={-1}>{error}</div>}
      <footer className="sw-footer"><button type="button" className="sw-secondary" onClick={onBack} disabled={busy}><ArrowLeft/> {step === 0 ? 'Cancelar' : 'Voltar'}</button><div>{canSkip && <button type="button" className="sw-skip" onClick={onSkip} disabled={busy}>Pular esta etapa</button>}<button type="button" className="sw-primary" onClick={onNext} disabled={nextDisabled || busy}>{busy ? 'Salvando…' : nextLabel}<ArrowRight/></button></div></footer>
    </div>
  </div>, document.body)
}
