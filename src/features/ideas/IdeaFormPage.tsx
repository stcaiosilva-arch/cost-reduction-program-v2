import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CircleDollarSign, Lightbulb, Link2, Package, Layers3, Workflow, Users, ImagePlus, Sparkles, Calculator, ChevronDown, Save, Pencil, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { useAuth } from '../../app/providers/AuthProvider'
import { ErrorState, LoadingState } from '../../components/feedback/States'
import { Field, Input, Select, Textarea } from '../../components/forms/Fields'
import { hasPermission } from '../../lib/permissions'
import { buildMbiId, parseMbiId } from '../../lib/mbi'
import { IDEA_STATUSES, INITIAL_IDEA_STATUS } from '../../lib/ideaStatus'
import { formatBRL } from '../../lib/utils/formatters'
import type { Idea, IdeaDraft, IdeaEvidence, IdeaEvidenceChanges, IdeaStatus, IdeaType } from '../../types/domain'
import { IdeaPhotoUpload } from './IdeaPhotoUpload'
import './idea-form.css'

const mbiMonths = Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2026, index, 1)) }))
const typeOptions = [
  { value: 'Package', label: 'Embalagem', description: 'Materiais, acondicionamento e retorno.', icon: Package, hint: 'Compare a embalagem atual com a proposta. Considere consumo, retorno e proteção da peça.' },
  { value: 'Parts', label: 'Peças', description: 'Componentes e especificações.', icon: Layers3, hint: 'Descreva o componente, a alteração proposta e o impacto no custo por peça.' },
  { value: 'Process', label: 'Processo', description: 'Operações, tempo e produtividade.', icon: Workflow, hint: 'Mostre onde há desperdício de tempo ou recursos e como a nova operação pode reduzi-lo.' },
] as const
const stepIcons = [Lightbulb, Users, CircleDollarSign, ImagePlus]
const stepDescriptions = ['Defina a melhoria', 'Conecte as pessoas', 'Dimensione o impacto', 'Confira e publique']
const stageHints = ['Uma oportunidade inicial para explorar com o time.', 'A oportunidade já foi registrada e organizada.', 'A ideia possui uma estimativa de economia para avaliar.', 'A iniciativa passou pela aprovação.', 'A melhoria já foi colocada em prática.', 'A ideia foi rejeitada e permanece no histórico.']

function makeInitialDraft(idea?: Idea): IdeaDraft {
  return idea ? {
    mbiId: idea.mbiId, title: idea.title, description: idea.description, category: idea.category, type: idea.type, status: idea.status,
    squadId: idea.squadId, department: idea.department, owner: idea.owner, creator: idea.creator,
    expectedSaving: idea.expectedSaving, approvedSaving: idea.approvedSaving, forecastSaving: idea.forecastSaving, actualSaving: idea.actualSaving,
    createdAt: idea.createdAt, submittedAt: idea.submittedAt, plannedImplementation: idea.plannedImplementation, actualImplementation: idea.actualImplementation,
    validation: idea.validation, priority: idea.priority, risk: idea.risk, tags: idea.tags,
  } : { title:'', description:'', category:'Embalagem', type:'Package', status:INITIAL_IDEA_STATUS, squadId:'squad-1', department:'Production Control', owner:'', creator:'Production Control Admin', expectedSaving:0, approvedSaving:0, forecastSaving:0, actualSaving:0, createdAt:new Date().toISOString().slice(0,10), plannedImplementation:'2026-12-15', validation:'Validação via SAP Containers', priority:'Média', risk:'Médio', tags:[] }
}

export function IdeaFormPage() {
  const { ideaId } = useParams()
  const { data, loading, error, reload, createIdea, updateIdea, getIdeaEvidence, saveIdeaEvidence } = useAppData()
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
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null)
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const [unitSaving, setUnitSaving] = useState('')
  const [annualVolume, setAnnualVolume] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const savingLock = useRef(false)
  const reducedMotion = useReducedMotion()
  useEffect(() => { headingRef.current?.focus() }, [step])
  useEffect(() => {
    if (fieldError) document.getElementById(`idea-${fieldError.field}`)?.focus()
  }, [step, fieldError])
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
  if (error || !data) return <ErrorState message={error ?? 'Dados indisponíveis.'} retry={() => void reload()}/>
  if (ideaId && !existing) return <ErrorState message="Ideia não encontrada."/>
  const set = <K extends keyof IdeaDraft>(key: K, value: IdeaDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    if (fieldError?.field === key) setFieldError(null)
  }
  if (!profile || !hasPermission(profile.role,existing?'canEditIdea':'canCreateIdea') || (existing && !hasPermission(profile.role,'canEditAllSquads') && profile.squadId!==existing.squadId)) return <ErrorState message="Seu perfil nao pode editar esta ideia."/>
  const canEditActualSaving = Boolean(existing && profile && hasPermission(profile.role, 'canEditSavings'))
  const legacyMbi = Boolean(linkMbi && draft.mbiId && !parseMbiId(draft.mbiId))
  const currentYear = new Date().getFullYear()
  const mbiYears = Array.from(new Set([...Array.from({ length: 11 }, (_, index) => currentYear - 5 + index), ...(parseMbiId(existing?.mbiId) ? [parseMbiId(existing?.mbiId)!.year] : [])])).sort((a, b) => a - b)
  const updateMbi = (month: string, year: string, number: string) => {
    setMbiMonth(month); setMbiYear(year); setMbiNumber(number)
    set('mbiId', buildMbiId(Number(month), Number(year), Number(number)))
  }
  const steps = ['Oportunidade', 'Responsabilidade', 'Saving anual', 'Evidências e revisão']
  const fail = (target: number, field: string, message: string) => { setStep(target); setFieldError({ field, message }); toast.error(message); return false }
  const validateStep = (target: number) => {
    if (target === 0 && (!draft.title.trim() || !draft.description.trim())) return fail(0, !draft.title.trim() ? 'title' : 'description', 'Preencha o título e a descrição da ideia.')
    if (target === 0 && linkMbi && !legacyMbi && !buildMbiId(Number(mbiMonth), Number(mbiYear), Number(mbiNumber))) return fail(0, 'mbiId', 'Preencha mês, ano e número do MBI. O número deve estar entre 1 e 9999.')
    if (target === 0 && draft.mbiId && data.ideas.some((idea) => idea.id !== existing?.id && idea.mbiId === draft.mbiId)) return fail(0, 'mbiId', 'Este MBI já está vinculado a outra ideia.')
    if (target === 1 && (!draft.owner.trim() || !draft.squadId || !data.squads.some((squad) => squad.id === draft.squadId))) return fail(1, !draft.owner.trim() ? 'owner' : 'squadId', 'Preencha o squad e o responsável.')
    if (target === 2 && (!Number.isFinite(draft.expectedSaving) || draft.expectedSaving < 0 || (canEditActualSaving && (!Number.isFinite(draft.actualSaving) || draft.actualSaving < 0)))) return fail(2, !Number.isFinite(draft.expectedSaving) || draft.expectedSaving < 0 ? 'expectedSaving' : 'actualSaving', 'Informe um saving válido, maior ou igual a zero.')
    return true
  }
  const goTo = (target: number) => {
    if (saving) return
    if (target > step && !Array.from({ length: target }, (_, index) => index).every(validateStep)) return
    setFieldError(null); setStep(target)
  }
  const next = () => goTo(Math.min(step + 1, steps.length - 1))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingLock.current) return
    if (step < steps.length - 1) { next(); return }
    if (![0,1,2].every(validateStep)) return
    savingLock.current = true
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
    finally { savingLock.current = false; setSaving(false) }
  }
  const selectedSquad = data.squads.find((item) => item.id === draft.squadId)
  const members = selectedSquad?.members?.filter((member) => member.active) ?? []
  const selectedType = typeOptions.find((item) => item.value === draft.type) ?? typeOptions[0]
  const calculatedSaving = Math.round(Number(unitSaving) * Number(annualVolume) * 100) / 100
  const canCalculate = unitSaving !== '' && annualVolume !== '' && Number(unitSaving) >= 0 && Number(annualVolume) > 0 && Number.isFinite(calculatedSaving)
  const titleMatches = draft.title.trim().length >= 12 ? data.ideas.filter((idea) => idea.id !== existing?.id && idea.title.toLocaleLowerCase().includes(draft.title.trim().toLocaleLowerCase())).slice(0, 2) : []
  const chooseType = (value: IdeaType) => {
    set('type', value)
    set('validation', value === 'Package' ? 'Validação via SAP Containers' : value === 'Parts' ? 'Validação via EO Approval' : 'Validação técnica específica')
  }
  const invalid = (field: string) => ({ id: `idea-${field}`, 'aria-invalid': fieldError?.field === field || undefined, 'aria-describedby': fieldError?.field === field ? 'idea-field-error' : undefined })
  const stepReady = [Boolean(draft.title.trim() && draft.description.trim() && (!linkMbi || draft.mbiId)), Boolean(draft.owner.trim() && selectedSquad), Number.isFinite(draft.expectedSaving) && draft.expectedSaving >= 0, false]
  const StepIcon = stepIcons[step]
  const helpNotes = [selectedType.hint, 'Escolha alguém que consiga acompanhar a iniciativa. As sugestões vêm dos membros ativos do squad selecionado.', 'Use a mesma base de 12 meses para comparar ideias. A calculadora é opcional e só altera a estimativa quando você aplicar o valor.', 'Confira os dados antes de salvar. As fotos ajudam a tornar a melhoria visível e podem ser adicionadas depois.']
  const reviewRows = [
    { label: 'Oportunidade', value: draft.title, detail: `${draft.category} · ${draft.type}`, step: 0 },
    { label: 'Responsabilidade', value: draft.owner, detail: selectedSquad?.name ?? 'Sem squad', step: 1 },
    { label: 'Saving anual estimado', value: formatBRL(draft.expectedSaving), detail: draft.expectedSaving === 0 ? 'Estimativa registrada como zero' : 'Potencial estimado para 12 meses', step: 2 },
  ]

  return <div className="idea-studio">
    <header className="is-heading"><div><div className="is-eyebrow"><Lightbulb size={15}/> DO INSIGHT AO IMPACTO <span>{existing ? 'EDITAR REGISTRO' : 'NOVA OPORTUNIDADE'}</span></div><h1>{existing ? 'Evolua sua ideia.' : 'Sua próxima grande ideia.'}<em>{existing ? 'Acompanhe cada avanço.' : 'Comece por aqui.'}</em></h1><p>Transforme uma oportunidade em um plano claro, com pessoas e valor conectados.</p></div><button type="button" className="is-back-link" disabled={saving} onClick={() => navigate(existing ? `/ideas/${existing.id}` : '/ideas')}><ArrowLeft size={15}/>Voltar para {existing ? 'a ideia' : 'ideias'}</button></header>
    <nav className="is-steps" aria-label="Etapas do cadastro">{steps.map((label, index) => {
      const Icon = stepIcons[index]
      return <button key={label} type="button" className={index === step ? 'active' : index < step && stepReady[index] ? 'complete' : ''} aria-current={index === step ? 'step' : undefined} disabled={saving} onClick={() => goTo(index)}><span className="is-step-icon">{index < step && stepReady[index] ? <Check size={18}/> : <Icon size={18}/>}</span><div><span>0{index + 1}</span><strong>{label}</strong><small>{stepDescriptions[index]}</small></div>{index === step && <motion.i layoutId="idea-form-progress" transition={{ duration: reducedMotion ? 0 : .2 }}/>}</button>
    })}</nav>
    <div className="is-layout">
      <form noValidate onSubmit={(event) => void submit(event)} className="is-form">
        <fieldset disabled={saving} className="is-fieldset">
          <div className="is-form-heading"><span className="is-section-icon"><StepIcon size={22}/></span><div><span className="is-eyebrow">ETAPA {step + 1} DE 4</span><h2 ref={headingRef} tabIndex={-1}>{['Conte a sua ideia', 'Responsabilidade e classificação', 'Saving anual', 'Evidências e revisão'][step]}</h2><p>{['Toda melhoria começa ao enxergar uma oportunidade.', 'Conecte a oportunidade a quem vai fazer acontecer.', canEditActualSaving ? 'Compare o potencial estimado com o resultado já apurado.' : 'Quanto esta melhoria pode economizar em um ano?', 'Uma última olhada antes de transformar a ideia em ação.'][step]}</p></div></div>
          {fieldError && <div className="is-error" role="alert" id="idea-field-error"><AlertCircle size={16}/>{fieldError.message}</div>}
          <motion.div key={step} className="is-step-content" initial={{ opacity: 0, y: reducedMotion ? 0 : 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .2 }}>
            {step === 0 && <>
              <Field label="Título da ideia" required><Input {...invalid('title')} required value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="Ex.: Reutilizar embalagens no transporte de peças"/></Field>
              <p className="is-field-hint">Um bom título diz o que vai mudar e onde está a melhoria.</p>
              {titleMatches.length > 0 && <div className="is-similar"><Lightbulb size={16}/><div><strong>Há ideias com um título parecido</strong><p>{titleMatches.map((idea) => idea.title).join(' · ')}</p><small>Vale conferir se a sua proposta complementa uma iniciativa existente.</small></div></div>}
              <fieldset className="is-type-field"><legend>Tipo de oportunidade</legend><div className="is-type-cards">{typeOptions.map(({ value, label, description, icon: Icon }) => <label key={value} className={draft.type === value ? 'selected' : ''}><input type="radio" name="idea-type" value={value} checked={draft.type === value} onChange={() => chooseType(value)}/><span className="is-type-top"><Icon size={21}/><i>{draft.type === value && <Check size={11}/>}</i></span><strong>{label}<small>{value}</small></strong><span>{description}</span></label>)}</div></fieldset>
              <Field label="Descrição" required><Textarea {...invalid('description')} required rows={5} value={draft.description} onChange={(event) => set('description', event.target.value)} placeholder="Qual é a situação atual? O que você propõe mudar? Que benefício espera alcançar?"/></Field>
              <div className="is-description-guide"><span>Para uma ideia clara:</span><span><i>1</i>Situação atual</span><span><i>2</i>Mudança proposta</span><span><i>3</i>Benefício esperado</span></div>
              <div className="is-category"><Field label="Categoria"><Select value={draft.category} onChange={(event) => set('category', event.target.value)}>{!['Embalagem', 'Logística', 'Material', 'Processo'].includes(draft.category) && <option>{draft.category}</option>}<option>Embalagem</option><option>Logística</option><option>Material</option><option>Processo</option></Select></Field><p>Use a categoria para facilitar a descoberta de ideias semelhantes.</p></div>
              <section className={`is-mbi ${linkMbi ? 'linked' : ''}`}><label className="is-mbi-toggle"><span className="is-section-icon"><Link2 size={18}/></span><span><strong>Vincular MBI existente</strong><small>Conecte ao identificador do sistema externo.</small></span><input type="checkbox" checked={linkMbi} onChange={(event) => { setLinkMbi(event.target.checked); setFieldError(null); if (!event.target.checked) set('mbiId', undefined); else set('mbiId', buildMbiId(Number(mbiMonth), Number(mbiYear), Number(mbiNumber))) }}/></label>
                {!linkMbi ? <p className="is-mbi-pending">MBI pendente — vincule assim que possível.</p> : legacyMbi ? <div className="is-legacy" id="idea-mbiId" tabIndex={-1}><strong>MBI legado: {draft.mbiId}</strong><p>Este valor não segue o padrão atual. Você pode manter o vínculo ou corrigi-lo agora.</p><button type="button" onClick={() => { set('mbiId', undefined); setMbiMonth(''); setMbiYear(String(currentYear)); setMbiNumber('') }}>Corrigir vínculo <ArrowRight size={14}/></button></div> : <div className="is-mbi-fields"><div className="is-three-cols"><Field label="Mês do MBI" required><Select {...invalid('mbiId')} value={mbiMonth} onChange={(event) => updateMbi(event.target.value, mbiYear, mbiNumber)}><option value="">Selecione</option>{mbiMonths.map((month) => <option key={month.value} value={month.value}>{month.value} — {month.label}</option>)}</Select></Field><Field label="Ano do MBI" required><Select value={mbiYear} onChange={(event) => updateMbi(mbiMonth, event.target.value, mbiNumber)}>{mbiYears.map((year) => <option key={year} value={year}>{year}</option>)}</Select></Field><Field label="Número do MBI" required><Input type="number" min="1" max="9999" step="1" value={mbiNumber} onChange={(event) => updateMbi(mbiMonth, mbiYear, event.target.value)} placeholder="Ex.: 73"/></Field></div><div className="is-mbi-preview"><span>Prévia do identificador</span><strong>{buildMbiId(Number(mbiMonth), Number(mbiYear), Number(mbiNumber)) ?? 'MBI-mês-ano-0000'}</strong></div></div>}
              </section>
            </>}
            {step === 1 && <>
              <div className="is-two-cols"><Field label="Squad" required><Select {...invalid('squadId')} required value={draft.squadId} onChange={(event) => set('squadId', event.target.value)}><option value="">Selecione o squad</option>{data.squads.filter(item=>hasPermission(profile.role,'canEditAllSquads')||item.id===profile.squadId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field><Field label="Responsável" required><Input {...invalid('owner')} required list="idea-owner-options" autoComplete="off" value={draft.owner} onChange={(event) => set('owner', event.target.value)} placeholder="Nome do responsável técnico"/></Field></div>
              <datalist id="idea-owner-options">{members.map((member) => <option key={member.id} value={member.name}/>)}</datalist>
              {members.length > 0 && <div className="is-member-suggestions"><span>Pessoas deste squad</span><div>{members.slice(0, 5).map((member) => <button type="button" key={member.id} aria-pressed={draft.owner === member.name} onClick={() => set('owner', member.name)}><i>{member.name.split(' ').filter(Boolean).slice(0, 2).map((word) => word[0]).join('')}</i>{member.name}{draft.owner === member.name && <Check size={12}/>}</button>)}</div><small>Você também pode digitar outro responsável.</small></div>}
              <div className="is-divider"/>
              <Field label="Classificação da ideia"><Select aria-label="Classificação da ideia" value={draft.status} onChange={(event) => set('status', event.target.value as IdeaStatus)}>{IDEA_STATUSES.map((status,index) => <option key={status} disabled={!hasPermission(profile.role,'canApproveIdea') && index>=3 && status!==draft.status}>{status}</option>)}</Select></Field>
              <div className="is-stage-preview" aria-label="Etapa selecionada no fluxo">{IDEA_STATUSES.map((status, index) => <div key={status} className={draft.status === status ? 'current' : ''} aria-current={draft.status === status ? 'step' : undefined}><span>{draft.status === status ? <Check size={13}/> : index + 1}</span><b>LI{index + 1}</b><small>{['Brainstorm', 'Registrada', 'Estimada', 'Aprovada', 'Implementada', 'Rejeitada'][index]}</small></div>)}</div>
              <div className="is-inline-note"><Lightbulb size={17}/><p>{stageHints[IDEA_STATUSES.indexOf(draft.status)]} Escolha a etapa que representa a situação atual.</p></div>
              {selectedSquad?.leader && <div className="is-squad-note"><Users size={17}/><div><strong>{selectedSquad.name}</strong><span>Liderança: {selectedSquad.leader}</span></div><small>{members.length} membros ativos</small></div>}
            </>}
            {step === 2 && <>
              <div className="is-saving-input"><span className="is-eyebrow">POTENCIAL DA OPORTUNIDADE</span><Field label="Saving anual estimado (R$)"><Input {...invalid('expectedSaving')} type="number" min="0" step="0.01" inputMode="decimal" value={draft.expectedSaving} onChange={(event) => set('expectedSaving', Number(event.target.value))}/></Field><p>{draft.expectedSaving > 0 ? `Equivale a ${formatBRL(draft.expectedSaving / 12)} por mês, se distribuído igualmente.` : 'Ainda sem estimativa? Você pode manter zero e complementar depois.'}</p></div>
              <section className="is-calculator"><button type="button" className="is-calculator-toggle" aria-expanded={calculatorOpen} aria-controls="idea-saving-calculator" onClick={() => setCalculatorOpen(!calculatorOpen)}><Calculator size={20}/><span><strong>Precisa de ajuda para estimar?</strong><small>Economia por unidade × volume anual</small></span><ChevronDown size={17} className={calculatorOpen ? 'open' : ''}/></button>{calculatorOpen && <div id="idea-saving-calculator" className="is-calculator-body"><div className="is-two-cols"><Field label="Economia por unidade (R$)"><Input type="number" min="0" step="0.01" inputMode="decimal" value={unitSaving} placeholder="Ex.: 2,50" onChange={(event) => setUnitSaving(event.target.value)}/></Field><Field label="Volume anual (unidades)"><Input type="number" min="0" step="any" inputMode="decimal" value={annualVolume} placeholder="Ex.: 40000" onChange={(event) => setAnnualVolume(event.target.value)}/></Field></div><div className="is-calculated-value"><div><span>Estimativa calculada / ano</span><strong>{canCalculate ? formatBRL(calculatedSaving) : '—'}</strong></div><button type="button" disabled={!canCalculate} onClick={() => { set('expectedSaving', calculatedSaving); toast.success('Estimativa aplicada ao saving anual.') }}>Usar estimativa <ArrowRight size={14}/></button></div><p>Considere o volume de um ano e a economia líquida por unidade. O valor só será aplicado ao clicar em “Usar estimativa”.</p></div>}</section>
              {canEditActualSaving && <div className="is-real-saving"><Field label="Saving real (R$)"><Input {...invalid('actualSaving')} type="number" min="0" step="0.01" inputMode="decimal" value={draft.actualSaving} onChange={(event) => set('actualSaving', Number(event.target.value))}/></Field><p>Informe somente o resultado já apurado para esta ideia.</p></div>}
              {existing && !canEditActualSaving && <p className="is-field-hint">O Saving real é informado posteriormente pelo ADMIN (Key Person).</p>}
              <div className="is-inline-note"><CircleDollarSign size={18}/><p>A estimativa representa o potencial da ideia. O resultado real é acompanhado separadamente, conforme a economia é apurada.</p></div>
            </>}
            {step === 3 && <>
              <div className="is-review-heading"><span><CheckCircle2 size={17}/>Confira o que vai ser salvo</span><small>Edite qualquer etapa antes de concluir.</small></div>
              <div className="is-review-list">{reviewRows.map((item) => <div key={item.label}><div><span>{item.label}</span><strong>{item.value}</strong><small>{item.detail}</small></div><button type="button" aria-label={`Editar ${item.label.toLowerCase()}`} onClick={() => goTo(item.step)}><Pencil size={14}/></button></div>)}</div>
              <div className="is-review-meta"><span><Link2 size={13}/>{draft.mbiId ?? 'MBI pendente'}</span><span>{draft.status}</span></div>
              <div className="is-evidence-heading"><h3>Mostre a transformação <span>OPCIONAL</span></h3><p>{existing ? 'Documente a situação original e o resultado da melhoria.' : 'Adicione o “Antes” agora. Você poderá completar o “Depois” ao editar a ideia.'}</p></div>
              {evidenceLoading ? <LoadingState label="Carregando evidências…"/> : <div className="idea-photo-grid"><IdeaPhotoUpload label="Antes" description="Situação atual ou problema identificado" current={currentEvidence.before} value={evidenceChanges.before} disabled={saving} onChange={(value) => setEvidenceChanges((current) => ({ ...current, before: value }))}/><IdeaPhotoUpload label="Depois" description="Resultado após a implementação" current={currentEvidence.after} value={evidenceChanges.after} disabled={!existing || saving} onChange={(value) => setEvidenceChanges((current) => ({ ...current, after: value }))}/></div>}
            </>}
          </motion.div>
          <footer className="is-actions"><button type="button" className="is-secondary" onClick={() => step === 0 ? navigate(existing ? `/ideas/${existing.id}` : '/ideas') : goTo(step - 1)}><ArrowLeft size={15}/>{step === 0 ? 'Cancelar' : 'Voltar'}</button><span>{step < 3 ? `Próximo: ${steps[step + 1]}` : 'Tudo pronto para salvar'}</span>{step < 3 ? <button key="continue" className="is-primary" type="button" onClick={(event) => { event.preventDefault(); next() }}>Continuar<ArrowRight size={16}/></button> : <button key="save" className="is-primary" type="submit" disabled={saving || evidenceLoading}><Save size={16}/>{saving ? 'Salvando…' : existing ? 'Salvar alterações' : 'Criar ideia'}</button>}</footer>
        </fieldset>
      </form>
      <aside className="is-sidebar" aria-label="Resumo da ideia">
        <section className="is-preview"><div className="is-preview-top"><span>PRÉVIA DA IDEIA</span><Lightbulb size={19}/></div><div className="is-preview-tags"><span>{draft.type}</span><span>{draft.status.match(/LI\d/)?.[0] ?? 'LI1'}</span></div><h2>{draft.title.trim() || 'Uma oportunidade esperando para ganhar forma.'}</h2><p>{draft.description.trim() || 'Conte sua proposta e acompanhe aqui como ela começa a tomar forma.'}</p><div className="is-preview-saving"><span>Saving anual estimado</span><strong>{formatBRL(draft.expectedSaving, true)}</strong><small>{draft.expectedSaving > 0 ? 'Potencial de economia informado' : 'Você pode estimar na etapa de saving'}</small></div><div className="is-preview-owner"><span>{draft.owner.trim() ? draft.owner.trim().split(' ').slice(0, 2).map((word) => word[0]).join('') : <Users size={17}/>}</span><div><strong>{draft.owner.trim() || 'Responsável a definir'}</strong><small>{selectedSquad?.name ?? 'Selecione um squad'}</small></div></div><div className="is-preview-decor" aria-hidden="true"><i/><i/><i/><i/><i/></div></section>
        <section className="is-guide"><span><Sparkles size={17}/>Uma ideia bem construída</span><p>{helpNotes[step]}</p><div><span className={stepReady[0] ? 'ready' : ''}><CheckCircle2 size={14}/>Oportunidade descrita</span><span className={stepReady[1] ? 'ready' : ''}><CheckCircle2 size={14}/>Responsável definido</span><span className={draft.expectedSaving > 0 ? 'ready' : ''}><CheckCircle2 size={14}/>Saving estimado {draft.expectedSaving === 0 && <small>opcional</small>}</span></div></section>
        <p className="is-draft-note">{existing ? 'As alterações' : 'Os dados'} serão salvos ao clicar em “{existing ? 'Salvar alterações' : 'Criar ideia'}”.</p>
      </aside>
    </div>
  </div>
}
