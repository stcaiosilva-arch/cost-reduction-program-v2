import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Idea } from '../../types/domain'
import type {
  MceActualInput,
  MceConfiguration,
  MceSaveMonthRequest,
  MceState,
} from '../../types/mce'
import { formatBRL } from '../../lib/utils/formatters'
import {
  addMonths,
  calculateActual,
  generateForecasts,
  roundMoney,
  validateConfiguration,
  validDate,
} from '../../lib/mce/calculations'
import { importBpWorkbook, parseBpPaste } from '../../lib/mce/workbook'
import { monthLabel } from '../../lib/mce/format'
import { StepWizard, type WizardStep } from '../../components/ui/StepWizard'
import toast from 'react-hot-toast'
import './mce-wizards.css'

const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const configSteps: WizardStep[] = [
  { label: 'Ideia e método' },
  { label: 'Base da ideia' },
  { label: 'Business Plan' },
  { label: 'Prévia' },
  { label: 'Confirmar' },
]
const closeSteps: WizardStep[] = [
  { label: 'Competência' },
  { label: 'Produção' },
  { label: 'Ideias' },
  { label: 'Exceções', optional: true },
  { label: 'Revisão' },
]
const blankEntry = (ideaId: string): MceActualInput => ({
  ideaId,
  volume: null,
  directValue: null,
  resolution: 'entered',
  overrideValue: null,
  reason: '',
  notes: '',
})
const emptyConfig = (idea?: Idea): MceConfiguration => ({
  ideaId: idea?.id ?? '',
  method: 'volume',
  annualSaving: 0,
  annualVolume: null,
  epiDate: idea?.actualImplementation ?? '',
  bpYear: new Date().getFullYear(),
  monthlyVolumes: Array(12).fill(0),
  monthlyValues: Array(12).fill(0),
  mismatchReason: '',
  notes: '',
})
function sanitizeConfig(value: unknown, fallback: MceConfiguration): MceConfiguration {
  if (!value || typeof value !== 'object') return fallback
  const saved = value as Partial<MceConfiguration>
  return {
    ...fallback,
    ...saved,
    ideaId: typeof saved.ideaId === 'string' ? saved.ideaId : fallback.ideaId,
    method: saved.method === 'direct' ? 'direct' : 'volume',
    annualSaving: typeof saved.annualSaving === 'number' ? saved.annualSaving : 0,
    annualVolume: typeof saved.annualVolume === 'number' ? saved.annualVolume : null,
    epiDate: typeof saved.epiDate === 'string' ? saved.epiDate : '',
    bpYear: Number.isInteger(saved.bpYear) ? saved.bpYear! : fallback.bpYear,
    monthlyVolumes:
      Array.isArray(saved.monthlyVolumes) && saved.monthlyVolumes.length === 12
        ? saved.monthlyVolumes
        : Array(12).fill(0),
    monthlyValues:
      Array.isArray(saved.monthlyValues) && saved.monthlyValues.length === 12
        ? saved.monthlyValues
        : Array(12).fill(0),
    mismatchReason: typeof saved.mismatchReason === 'string' ? saved.mismatchReason : '',
    notes: typeof saved.notes === 'string' ? saved.notes : '',
  }
}
const sum = (values: number[]) => roundMoney(values.reduce((s, v) => s + v, 0))
function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="mw-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
function focusNext(e: KeyboardEvent<HTMLElement>) {
  if (
    e.key !== 'Enter' ||
    e.nativeEvent.isComposing ||
    e.currentTarget instanceof HTMLTextAreaElement
  )
    return
  e.preventDefault()
  const fields = [
    ...(e.currentTarget
      .closest('.sw-content')
      ?.querySelectorAll<HTMLElement>(
        'input:not([disabled]):not([type="file"]),select:not([disabled]),textarea:not([disabled])',
      ) ?? []),
  ]
  const visible = fields.filter((field) => !field.closest('details:not([open])'))
  const next = visible[visible.indexOf(e.currentTarget) + (e.shiftKey ? -1 : 1)]
  next?.focus()
  if (next instanceof HTMLInputElement && ['number', 'text'].includes(next.type)) next.select()
}
function readDraft<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
function useDraftSave(key: string, value: unknown, enabled = true) {
  const [error, setError] = useState('')
  useEffect(() => {
    if (!enabled) return
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(value))
        setError('')
      } catch {
        setError('Falha ao salvar o rascunho no navegador. Salve no sistema antes de sair.')
      }
    }, 250)
    return () => window.clearTimeout(timer)
  }, [key, value, enabled])
  return error
}

export function MceConfigurationWizard({
  ideas,
  initial,
  actorKey,
  onSave,
  onClose,
}: {
  ideas: Idea[]
  initial?: MceConfiguration
  actorKey: string
  onSave: (c: MceConfiguration) => Promise<void>
  onClose: () => void
}) {
  const key = `crp-mce-config-draft:${actorKey}:${initial?.ideaId ?? 'new'}`
  const [draft, setDraft] = useState(() => {
    const fallback = initial ?? emptyConfig(ideas[0])
    return sanitizeConfig(readDraft<unknown>(key, fallback), fallback)
  })
  const [step, setStep] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [paste, setPaste] = useState(''),
    [completed, setCompleted] = useState(false)
  const draftError = useDraftSave(key, draft, !completed)
  const { forecast, issues } = useMemo(() => {
    const issues = validateConfiguration(draft)
    try { return { forecast: issues.length ? [] : generateForecasts(draft), issues } }
    catch (reason) { return { forecast: [], issues: [reason instanceof Error ? reason.message : 'Revise os valores do BP.'] } }
  }, [draft])
  const idea = ideas.find((i) => i.id === draft.ideaId)
  const set = <K extends keyof MceConfiguration>(k: K, v: MceConfiguration[K]) =>
    setDraft((c) => ({ ...c, [k]: v }))
  const slots = draft.method === 'volume' ? draft.monthlyVolumes : draft.monthlyValues
  const setSlots = (v: number[]) =>
    set(draft.method === 'volume' ? 'monthlyVolumes' : 'monthlyValues', v)
  const close = () => {
    if (
      !busy &&
      window.confirm('Fechar o assistente? O rascunho continuará salvo neste navegador.')
    ) {
      try {
        localStorage.setItem(key, JSON.stringify(draft))
      } catch {
        /* autosave warns */
      }
      onClose()
    }
  }
  const next = async () => {
    setError('')
    if (step === 0 && !idea) {
      setError('Selecione uma ideia existente.')
      return
    }
    if (
      step === 1 &&
      (!validDate(draft.epiDate) ||
        !Number.isFinite(draft.annualSaving) ||
        (draft.method === 'volume' && (!draft.annualVolume || draft.annualVolume < 1)))
    ) {
      setError('Preencha Annual Saving, EPI Date e volume anual válido.')
      return
    }
    if (step >= 2 && issues.length) {
      setError(issues.join(' '))
      return
    }
    if (step < 4) {
      setStep(step + 1)
      return
    }
    setBusy(true)
    try {
      await onSave({
        ...draft,
        annualVolume: draft.method === 'direct' ? null : draft.annualVolume,
      })
      setCompleted(true)
      try { localStorage.removeItem(key) } catch { toast.error('Configuração salva. Não foi possível limpar o rascunho deste navegador.') }
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar a configuração.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <StepWizard
      title="Configurar ideia no MCE"
      subtitle="Base oficial e memória de cálculo por competência."
      steps={configSteps}
      step={step}
      onStep={(n) => {
        if (n < step) setStep(n)
      }}
      onBack={() => (step ? setStep(step - 1) : close())}
      onNext={() => void next()}
      onClose={close}
      nextLabel={step === 4 ? 'Salvar configuração' : 'Continuar'}
      busy={busy}
      error={error || draftError}
    >
      {step === 0 && (
        <section className="mw-section">
          <h3>Qual ideia entra no controle?</h3>
          <Field label="Ideia / MBI">
            <select
              value={draft.ideaId}
              disabled={Boolean(initial)}
              onChange={(e) => setDraft(emptyConfig(ideas.find((i) => i.id === e.target.value)))}
              onKeyDown={focusNext}
            >
              <option value="">Selecione</option>
              {ideas.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.mbiId ?? 'MBI pendente'} · {i.title}
                </option>
              ))}
            </select>
          </Field>
          <div className="mw-method">
            <button
              aria-pressed={draft.method === 'volume'}
              onClick={() => set('method', 'volume')}
            >
              <b>Por volume</b>
              <small>Saving por carro × produção mensal</small>
            </button>
            <button
              aria-pressed={draft.method === 'direct'}
              onClick={() => set('method', 'direct')}
            >
              <b>Valor mensal direto</b>
              <small>Labor, Expenses e outras economias</small>
            </button>
          </div>
        </section>
      )}
      {step === 1 && (
        <section className="mw-section">
          <h3>Base oficial da ideia</h3>
          <div className="mw-form-grid">
            <Field
              label="Annual Saving MCE (R$)"
              hint="Independente do saving estimado e do aprovado."
            >
              <input
                type="number"
                step="0.01"
                value={draft.annualSaving}
                onChange={(e) => set('annualSaving', Number(e.target.value))}
                onKeyDown={focusNext}
              />
            </Field>
            {draft.method === 'volume' && (
              <Field label="Volume anual BP (carros)">
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draft.annualVolume ?? ''}
                  onChange={(e) =>
                    set('annualVolume', e.target.value === '' ? null : Number(e.target.value))
                  }
                  onKeyDown={focusNext}
                />
              </Field>
            )}
            <Field label="EPI Date" hint="Até dia 10 inclui o mês; após dia 10 começa no seguinte.">
              <input
                type="date"
                value={draft.epiDate}
                onChange={(e) => set('epiDate', e.target.value)}
                onKeyDown={focusNext}
              />
            </Field>
            <Field label="Observações">
              <textarea value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        </section>
      )}
      {step === 2 && (
        <section className="mw-section">
          <h3>Business Plan · janeiro a dezembro</h3>
          <Field label="Ano-base do BP">
            <input
              type="number"
              min="1900"
              max="2200"
              value={draft.bpYear}
              onChange={(e) => set('bpYear', Number(e.target.value))}
            />
          </Field>
          <div className="mw-month-grid">
            {months.map((m, index) => (
              <Field key={m} label={`${draft.method === 'volume' ? 'Volume' : 'Valor'} ${m}`}>
                <input
                  type="number"
                  min={draft.method === 'volume' ? 0 : undefined}
                  step={draft.method === 'volume' ? 1 : 0.01}
                  value={slots[index]}
                  onChange={(e) =>
                    setSlots(slots.map((v, i) => (i === index ? Number(e.target.value) : v)))
                  }
                  onKeyDown={focusNext}
                />
              </Field>
            ))}
          </div>
          {draft.method === 'direct' && (
            <button
              className="mw-inline-action"
              onClick={() => setSlots(Array(12).fill(roundMoney(draft.annualSaving / 12)))}
            >
              Distribuir Annual Saving ÷ 12
            </button>
          )}
          <div className="mw-import">
            <textarea
              aria-label="Colar 12 valores"
              placeholder="Cole Jan–Dez separados por tabulação ou quebra de linha"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
            <button
              onClick={() => {
                try {
                  setSlots(parseBpPaste(paste, draft.method === 'direct'))
                  setPaste('')
                  setError('')
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Valores inválidos.')
                }
              }}
            >
              Aplicar valores
            </button>
            <label>
              Importar XLSX
              <input
                type="file"
                accept=".xlsx"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try {
                    setSlots(await importBpWorkbook(file, draft.method === 'direct'))
                    setError('')
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Arquivo inválido.')
                  }
                }}
              />
            </label>
          </div>
          <p>XLSX: cabeçalho Jan–Dez e uma linha de valores, ou duas colunas Mês e Volume/Valor.</p>
          <p>
            Total:{' '}
            <b>
              {draft.method === 'volume'
                ? sum(slots).toLocaleString('pt-BR')
                : formatBRL(sum(slots))}
            </b>
          </p>
          {draft.method === 'volume' && sum(slots) !== draft.annualVolume && (
            <Field label="Justificativa da diferença BP anual × mensal">
              <textarea
                value={draft.mismatchReason}
                onChange={(e) => set('mismatchReason', e.target.value)}
              />
            </Field>
          )}
        </section>
      )}
      {step === 3 && (
        <section className="mw-section">
          <h3>Prévia das 13 competências</h3>
          <p>
            O BP informado se repete por mês calendário para a parcela do ano seguinte. Revise os
            valores; revisões futuras preservarão meses fechados.
          </p>
          <div className="mw-preview">
            {forecast.map((row) => (
              <div key={row.month}>
                <span>
                  {monthLabel(row.month)}
                  {row.month.slice(0, 4) !== forecast[0]?.month.slice(0, 4) && (
                    <small>Carry over</small>
                  )}
                </span>
                <b>{formatBRL(row.planned)}</b>
                <small>
                  {draft.method === 'volume'
                    ? `${row.plannedVolume} carros × R$ ${row.savingPerUnit.toLocaleString('pt-BR', { maximumFractionDigits: 6 })}`
                    : 'Valor BP direto'}
                </small>
              </div>
            ))}
          </div>
        </section>
      )}
      {step === 4 && (
        <section className="mw-section mw-review">
          <h3>Confirmar configuração</h3>
          <p>
            {idea?.mbiId ?? 'MBI pendente'} · {idea?.title}
          </p>
          <p>Annual Saving MCE: {formatBRL(draft.annualSaving)}</p>
          <p>
            Janela: {monthLabel(forecast[0]?.month ?? '')} a{' '}
            {monthLabel(forecast.at(-1)?.month ?? '')}
          </p>
          <p>Carry over: {formatBRL(sum(forecast.map((f) => f.carryOver)))}</p>
          <p>
            Previsões abertas serão atualizadas e a apuração correspondente precisará ser revisada.
            Competências fechadas manterão suas bases originais.
          </p>
          <details>
            <summary>Total opcional dos 13 meses</summary>
            {formatBRL(sum(forecast.map((f) => f.planned)))}
          </details>
        </section>
      )}
    </StepWizard>
  )
}

export function MceClosingWizard({
  month,
  state,
  ideas,
  actorKey,
  onSave,
  onClose,
}: {
  month: string
  state: MceState
  ideas: Idea[]
  actorKey: string
  onSave: (r: MceSaveMonthRequest) => Promise<void>
  onClose: () => void
}) {
  const forecasts = useRef(state.forecasts.filter((f) => f.month === month)).current
  const revision = state.closures.find((c) => c.month === month)?.revision ?? 0
  const expectedRevision = useRef(revision).current
  const key = `crp-mce-close-draft:${actorKey}:${month}:${expectedRevision}`
  const [entries, setEntries] = useState<MceActualInput[]>(() => {
    const saved = readDraft<MceActualInput[]>(key, [])
    return forecasts.map((f) => ({
      ...blankEntry(f.ideaId),
      ...((Array.isArray(saved) ? saved : []).find((e) => e.ideaId === f.ideaId) ??
        state.actuals.find((a) => a.month === month && a.ideaId === f.ideaId)),
    }))
  })
  const [step, setStep] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [completed, setCompleted] = useState(false)
  const draftError = useDraftSave(key, entries, !completed)
  const update = (id: string, patch: Partial<MceActualInput>) =>
    setEntries((current) => current.map((e) => (e.ideaId === id ? { ...e, ...patch } : e)))
  const computed = entries.map((e) => {
    try {
      return calculateActual(
        forecasts.find((f) => f.ideaId === e.ideaId)!,
        e,
      )
    } catch {
      return null
    }
  })
  const pending = computed.filter((v) => !v).length
  const exceptions = entries.filter(
    (e, index) =>
      e.resolution !== 'entered' ||
      e.overrideValue !== null ||
      (computed[index] !== null &&
        Math.abs(computed[index]!.actual - forecasts[index].planned) > 0.01),
  )
  const close = () => {
    if (!busy && window.confirm('Fechar o assistente? O rascunho ficará salvo neste navegador.')) {
      try {
        localStorage.setItem(key, JSON.stringify(entries))
      } catch {
        /* autosave warns */
      }
      onClose()
    }
  }
  const preset = (entry: MceActualInput, mode: 'planned' | 'previous' | 'zero' | 'na') => {
    const f = forecasts.find((f) => f.ideaId === entry.ideaId)!
    if (mode === 'zero' || mode === 'na') {
      update(entry.ideaId, {
        volume: 0,
        directValue: 0,
        resolution: mode === 'zero' ? 'no_production' : 'not_applicable',
        overrideValue: null,
        reason: mode === 'zero' ? 'Sem produção' : 'Não aplicável no período',
      })
      return
    }
    if (mode === 'previous') {
      const previous = state.actuals.find(
        (a) => a.ideaId === entry.ideaId && a.month === addMonths(month, -1),
      )
      if (!previous) {
        setError('Não há lançamento na competência anterior para esta ideia.')
        return
      }
      update(entry.ideaId, {
        volume: previous.volume,
        directValue: previous.directValue,
        resolution: previous.resolution,
        overrideValue: null,
        reason: previous.reason,
      })
      return
    }
    update(entry.ideaId, {
      volume: f.method === 'volume' ? f.plannedVolume : null,
      directValue: f.method === 'direct' ? f.planned : null,
      resolution: 'entered',
      overrideValue: null,
      reason: '',
    })
  }
  const save = async (closeMonth: boolean) => {
    setError('')
    if (revision !== expectedRevision) {
      setError('A competência mudou. Feche e reabra o assistente para carregar a revisão atual.')
      return
    }
    if (closeMonth && (!forecasts.length || pending)) {
      setError(`Há ${pending} ideia(s) pendente(s). Complete a apuração.`)
      return
    }
    if (closeMonth && exceptions.some((e) => !e.reason.trim())) {
      setError('Justifique os desvios na etapa Exceções.')
      return
    }
    setBusy(true)
    try {
      await onSave({
        month,
        entries: entries.filter((_, i) => computed[i] !== null),
        close: closeMonth,
        expectedRevision,
      })
      setCompleted(true)
      try {
        localStorage.removeItem(key)
        if (!closeMonth) localStorage.setItem(
          `crp-mce-close-draft:${actorKey}:${month}:${expectedRevision + 1}`,
          JSON.stringify(entries),
        )
      } catch { toast.error('Salvo no sistema. Não foi possível preservar campos incompletos neste navegador.') }
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar o fechamento.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <StepWizard
      title={`Fechamento MCE · ${monthLabel(month)}`}
      subtitle="Informe o realizado e compare com o Business Plan."
      steps={closeSteps}
      step={step}
      onStep={(n) => {
        if (n < step) setStep(n)
      }}
      onBack={() => (step ? setStep(step - 1) : close())}
      onNext={() => (step < 4 ? setStep(step + 1) : void save(true))}
      onClose={close}
      onSkip={() => setStep(4)}
      canSkip={step === 3 && !exceptions.length}
      nextLabel={step === 4 ? 'Fechar competência' : 'Continuar'}
      nextDisabled={step === 4 && (!forecasts.length || pending > 0)}
      busy={busy}
      error={error || draftError}
    >
      {step === 0 && (
        <section className="mw-section">
          <h3>Competência selecionada</h3>
          <p>
            {monthLabel(month)} · {forecasts.length} ideias · revisão {expectedRevision}
          </p>
          <p>
            Ausência de dado permanece pendente. Zero é um valor informado. O fechamento bloqueia
            PLAN e REAL até uma reabertura justificada.
          </p>
        </section>
      )}
      {step === 1 && (
        <section className="mw-section">
          <h3>Produção real</h3>
          <p>Informe o volume aplicável a cada ideia. Enter seleciona o próximo campo.</p>
          <div className="mw-actual-list">
            {forecasts
              .filter((f) => f.method === 'volume')
              .map((f) => {
                const entry = entries.find((e) => e.ideaId === f.ideaId)!
                return (
                  <article key={f.ideaId}>
                    <header>
                      <b>{ideas.find((i) => i.id === f.ideaId)?.title ?? f.ideaId}</b>
                      <span>BP: {f.plannedVolume} carros</span>
                    </header>
                    <Field
                      label={`Volume produzido · ${ideas.find((i) => i.id === f.ideaId)?.mbiId ?? f.ideaId}`}
                    >
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={entry.volume ?? ''}
                        onChange={(e) =>
                          update(f.ideaId, {
                            volume: e.target.value === '' ? null : Number(e.target.value),
                            resolution: 'entered',
                          })
                        }
                        onKeyDown={focusNext}
                      />
                    </Field>
                    <div className="mw-presets">
                      <button onClick={() => preset(entry, 'planned')}>Usar planejado</button>
                      <button onClick={() => preset(entry, 'previous')}>
                        Repetir mês anterior
                      </button>
                      <button onClick={() => preset(entry, 'zero')}>Sem produção</button>
                    </div>
                  </article>
                )
              })}
          </div>
          {!forecasts.some((f) => f.method === 'volume') && (
            <p>As ideias utilizam valor direto. Continue para informar o saving.</p>
          )}
        </section>
      )}
      {step === 2 && (
        <section className="mw-section">
          <h3>Conferir cada ideia</h3>
          <div className="mw-actual-list">
            {forecasts.map((f, index) => {
              const entry = entries[index]
              return (
                <article key={f.ideaId}>
                  <header>
                    <b>{ideas.find((i) => i.id === f.ideaId)?.title ?? f.ideaId}</b>
                    <span>PLAN {formatBRL(f.planned)}</span>
                  </header>
                  {f.method === 'direct' && (
                    <Field
                      label={`Saving real · ${ideas.find((i) => i.id === f.ideaId)?.mbiId ?? f.ideaId}`}
                    >
                      <input
                        type="number"
                        step="0.01"
                        value={entry.directValue ?? ''}
                        onChange={(e) =>
                          update(f.ideaId, {
                            directValue: e.target.value === '' ? null : Number(e.target.value),
                            resolution: 'entered',
                          })
                        }
                        onKeyDown={focusNext}
                      />
                    </Field>
                  )}
                  <p aria-live="polite">
                    REAL: <b>{computed[index] ? formatBRL(computed[index]!.actual) : 'Pendente'}</b>
                  </p>
                  <div className="mw-presets">
                    <button onClick={() => preset(entry, 'planned')}>Usar planejado</button>
                    <button onClick={() => preset(entry, 'previous')}>Repetir anterior</button>
                    <button onClick={() => preset(entry, 'na')}>Não aplicável</button>
                  </div>
                  <details>
                    <summary>Ajuste excepcional</summary>
                    <Field
                      label={`Ajuste em reais · ${f.ideaId}`}
                      hint="Substitui o calculado e exige motivo."
                    >
                      <input
                        type="number"
                        step="0.01"
                        value={entry.overrideValue ?? ''}
                        onChange={(e) =>
                          update(f.ideaId, {
                            overrideValue: e.target.value === '' ? null : Number(e.target.value),
                            resolution: 'entered',
                          })
                        }
                      />
                    </Field>
                  </details>
                </article>
              )
            })}
          </div>
        </section>
      )}
      {step === 3 && (
        <section className="mw-section">
          <h3>Exceções e desvios</h3>
          {!exceptions.length ? (
            <p>Nenhuma exceção. Você pode pular esta etapa.</p>
          ) : (
            exceptions.map((entry) => (
              <article className="mw-exceptions" key={entry.ideaId}>
                <b>{ideas.find((i) => i.id === entry.ideaId)?.title}</b>
                <Field label={`Motivo · ${entry.ideaId}`}>
                  <input
                    list="mce-reasons"
                    value={entry.reason}
                    onChange={(e) => update(entry.ideaId, { reason: e.target.value })}
                    onKeyDown={focusNext}
                  />
                </Field>
                <Field label="Observação">
                  <textarea
                    value={entry.notes}
                    onChange={(e) => update(entry.ideaId, { notes: e.target.value })}
                  />
                </Field>
              </article>
            ))
          )}
          <datalist id="mce-reasons">
            {[
              'Volume diferente do BP',
              'Sem produção',
              'Parada de produção',
              'Não aplicável no período',
              'Revisão de valor unitário',
              'Ajuste de apuração',
            ].map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </section>
      )}
      {step === 4 && (
        <section className="mw-section">
          <h3>Revisar e fechar</h3>
          <div className="mw-summary">
            <div>
              <span>PLAN</span>
              <b>{formatBRL(sum(forecasts.map((f) => f.planned)))}</b>
            </div>
            <div>
              <span>REAL {pending ? 'parcial' : ''}</span>
              <b>{formatBRL(sum(computed.map((a) => a?.actual ?? 0)))}</b>
            </div>
            <div>
              <span>Variação {pending ? 'parcial' : ''}</span>
              <b>
                {formatBRL(
                  sum(computed.map((a) => a?.actual ?? 0)) - sum(forecasts.map((f) => f.planned)),
                )}
              </b>
            </div>
            <div>
              <span>Pendentes</span>
              <b>{pending}</b>
            </div>
          </div>
          <p>O rascunho salva entradas válidas. Dados incompletos ficam neste navegador.</p>
          <button className="mw-inline-action" disabled={busy} onClick={() => void save(false)}>
            Salvar rascunho no sistema
          </button>
        </section>
      )}
    </StepWizard>
  )
}
