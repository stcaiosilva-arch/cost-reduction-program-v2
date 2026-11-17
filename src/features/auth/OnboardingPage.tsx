import { useState, type FormEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowRight, Check, Eye, EyeOff, Lightbulb, Users, ChartNoAxesCombined, CalendarCheck } from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { Button } from '../../components/ui/Button'
import { LoadingState } from '../../components/feedback/States'
import { lanRequest } from '../../services/lanTransport'
import { isLanShared } from '../../lib/dataMode'
import type { Profile } from '../../types/domain'

function BlurFade({children,delay=0}:{children:ReactNode;delay?:number}){
  const reduced=useReducedMotion()
  return <motion.div initial={reduced?false:{opacity:0,filter:'blur(10px)',y:16}} animate={{opacity:1,filter:'blur(0px)',y:0}} transition={{duration:reduced?0:0.65,delay:reduced?0:delay,ease:'easeOut'}}>{children}</motion.div>
}
interface Lookup { person:{id:string;name:string;completed:boolean;managementArea?:string}|null;squads:{id:string;name:string}[] }
const requirements=[{label:'8 caracteres ou mais',test:(p:string)=>p.length>=8},{label:'Uma letra maiúscula',test:(p:string)=>/[A-Z]/.test(p)},{label:'Um número',test:(p:string)=>/[0-9]/.test(p)},{label:'Um caractere especial',test:(p:string)=>/[^\p{L}\p{N}\s]/u.test(p)}]
const features=[{icon:Lightbulb,title:'Ideias que viram resultado',text:'Registre oportunidades de redução de custos e acompanhe cada ideia até sua implementação.'},{icon:Users,title:'Colaboração nos squads',text:'Encontre seu time e participe das iniciativas do programa com responsabilidades claras.'},{icon:CalendarCheck,title:'Ações e reuniões em um só lugar',text:'Acompanhe prazos, responsáveis e próximos passos para fazer as iniciativas avançarem.'},{icon:ChartNoAxesCombined,title:'Resultados que você acompanha',text:'Explore os indicadores disponíveis para seu perfil e acompanhe os savings do programa.'}]
const managementFeatures=[{icon:ChartNoAxesCombined,title:'Metas e savings em perspectiva',text:'Acompanhe meta, forecast, realizado e atingimento para identificar gaps e orientar prioridades.'},{icon:Lightbulb,title:'Visibilidade do portfólio',text:'Entenda a evolução das ideias, da oportunidade à implementação, e o potencial de redução de custos.'},{icon:CalendarCheck,title:'Foco nos pontos de atenção',text:'Identifique ações, prazos e pendências que precisam de acompanhamento para as iniciativas avançarem.'},{icon:Users,title:'Conexão entre áreas e squads',text:'Observe a contribuição das equipes e use uma visão compartilhada para apoiar decisões e colaboração.'}]
export default function OnboardingPage({manager=false}:{manager?:boolean}){
  const {profile,loading,signIn}=useAuth()
  const [step,setStep]=useState(-1),[hmc,setHmc]=useState(''),[lookup,setLookup]=useState<Lookup|null>(null),[name,setName]=useState(''),[squadId,setSquadId]=useState(''),[confirmed,setConfirmed]=useState(false),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  if(loading)return <LoadingState label="Recuperando sessão…"/>
  if(profile)return <Navigate to={profile.role==='SQUAD_MEMBER'?'/ideas':'/dashboard'} replace/>
  const onboardingPath=manager?'/auth/onboarding/manager':'/auth/onboarding'
  const back=()=>{setError('');setStep(step-1)}
  const submit=async(event:FormEvent)=>{
    event.preventDefault();if(busy)return
    setError('');setBusy(true)
    try{
      if(step===1){const result=await lanRequest<Lookup>(onboardingPath+'/lookup','POST',{hmc});if(manager&&!result.person)throw new Error('Cadastro gerencial não encontrado. Contate o administrador.');setLookup(result);setConfirmed(false);setName('');setSquadId('');setStep(2)}
      else if(step===2){if(!confirmed)throw new Error('Confirme seus dados para continuar.');setStep(lookup?.person?4:3)}
      else if(step===3)setStep(4)
      else if(step===4){
        if(!requirements.every(r=>r.test(password)))throw new Error('Atenda a todos os requisitos da senha.')
        if(password!==confirmation)throw new Error('As senhas não coincidem.')
        await lanRequest<Profile>(onboardingPath+'/complete','POST',{hmc,...(lookup?.person?{profileId:lookup.person.id}:{name,...(squadId?{squadId}:{})}),confirmed:true,password,confirmation})
        await signIn(hmc,password)
      }
    }catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível continuar. Tente novamente.')}
    finally{setBusy(false)}
  }
  return <main className={`onboarding-page immersive-onboarding ${step<1?'onboarding-intro':''}`}>
    <div className="onboarding-ambient" aria-hidden="true"><i/><i/><div/></div>
    <header className="onboarding-header"><Link to={manager?"/onboardinggerencial":"/onboarding"} aria-label="Cost Reduction Program"><img src="/crp-logo-white.png" alt="Cost Reduction Program"/></Link><span>HYUNDAI MOTOR BRASIL <b>Cost Reduction Program</b></span><Link to="/login">Já tenho acesso <ArrowRight size={15}/></Link></header>
    {step>=1&&<nav className="onboarding-progress" aria-label="Progresso do primeiro acesso">{['HMC','Identificação',...(manager||lookup?.person?[]:['Squad']),'Senha'].map((label,i)=><span key={label} aria-current={i===(lookup?.person&&step===4?2:step-1)?'step':undefined}><small>{String(i+1).padStart(2,'0')}</small>{label}</span>)}</nav>}
    <section className="onboarding-content"><div className={`onboarding-form ${step<1?'onboarding-wide':'login-form'}`}>
      {!isLanShared?<><h2>Primeiro acesso</h2><p>O onboarding está disponível no servidor LAN do programa.</p><Link to="/login">Ir para o login</Link></>:step===-1?<div className="onboarding-welcome">
        <BlurFade><img className="onboarding-hero-logo" src="/crp-logo-white.png" alt="Cost Reduction Program"/></BlurFade>
        <BlurFade delay={0.15}><span className="onboarding-eyebrow">{manager?'GESTÃO · FOCO · RESULTADOS':'PESSOAS · IDEIAS · RESULTADOS'}</span><h1>{manager?'Boas-vindas à visão gerencial do':'Boas-vindas ao'}<br/><em>Cost Reduction Program.</em></h1></BlurFade>
        <BlurFade delay={0.3}><p>{manager?<>Conecte prioridades, equipes e resultados.<br/>Uma visão do programa para apoiar suas decisões.</>:<>Grandes resultados começam com pessoas como você.<br/>Seu próximo passo pode fazer a diferença.</>}</p></BlurFade>
        <BlurFade delay={0.45}><Button className="onboarding-cta" onClick={()=>setStep(0)}><span>Vamos começar</span><ArrowRight size={20}/></Button><small className="onboarding-hint">{manager?'Conheça os indicadores. Prepare seu acesso gerencial.':'Conheça o programa. Prepare seu acesso. Faça parte.'}</small></BlurFade>
      </div>:step===0?<>
        <BlurFade><span className="onboarding-eyebrow">{manager?'INFORMAÇÃO PARA ORIENTAR DECISÕES.':'UM PROGRAMA. MUITAS POSSIBILIDADES.'}</span><h2>{manager?'Do potencial à entrega de resultados.':'Suas ideias têm espaço aqui.'}</h2><p className="onboarding-feature-lead">{manager?'O propósito é dar clareza à evolução do programa: acompanhar indicadores, reconhecer oportunidades e direcionar o apoio às equipes.':'Tudo o que você precisa para transformar oportunidades em resultados, junto com seu time.'}</p></BlurFade>
        <div className="onboarding-features">{(manager?managementFeatures:features).map(({icon:Icon,title,text},index)=><BlurFade key={title} delay={0.1+index*0.1}><article><Icon size={24} aria-hidden="true"/><div><h3>{title}</h3><p>{text}</p></div></article></BlurFade>)}</div>
        <BlurFade delay={0.5}><Button className="onboarding-cta" onClick={()=>setStep(1)}><span>Preparar meu acesso</span><ArrowRight size={18}/></Button></BlurFade>
      </>:<form onSubmit={event=>void submit(event)} aria-busy={busy}>
        <div key={step} className="onboarding-stage"><BlurFade>
        {step===1&&<><h2>Qual é o seu HMC?</h2><p>{manager?'Vamos localizar seu cadastro gerencial para confirmar sua identidade.':'Vamos verificar se você já faz parte do programa.'}</p><label className="login-label" htmlFor="onboarding-hmc">Código HMC</label><div className="login-input"><input autoFocus id="onboarding-hmc" autoComplete="username" inputMode="numeric" pattern="[0-9]{8}" minLength={8} maxLength={8} required value={hmc} onChange={e=>setHmc(e.target.value.replace(/\D/g,''))} placeholder="Digite os 8 números do seu HMC" disabled={busy}/></div></>}
        {step===2&&(lookup?.person?.completed?<><h2>Seu acesso já está pronto</h2><p>O primeiro acesso deste HMC já foi concluído. Use sua senha na tela de login.</p><Link to="/login">Entrar no programa</Link></>:<><h2>{lookup?.person?'Encontramos seu cadastro':'Vamos conhecer você'}</h2>{lookup?.person?<div className="onboarding-person"><strong>{lookup.person.name}</strong><p>HMC {hmc}</p>{manager&&<p>{lookup.person.managementArea||'Área gerencial em confirmação'}</p>}</div>:<><p>Seu HMC {hmc} ainda não está cadastrado. Vamos criar sua conta agora. Comece pelo seu nome completo.</p><label className="login-label" htmlFor="onboarding-name">Nome completo</label><div className="login-input"><input autoFocus id="onboarding-name" autoComplete="name" required minLength={3} maxLength={150} value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></div></>}
          <label className="onboarding-confirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required disabled={busy}/><span>Confirmo que sou {lookup?.person?.name??(name||'a pessoa informada')}, HMC {hmc}. Conferi os dados antes de continuar.</span></label>
          <button className="onboarding-back" type="button" onClick={()=>{setStep(1);setConfirmed(false);setError('')}}>Não sou essa pessoa / corrigir HMC</button>
        </>)}
        {step===3&&<><h2>Qual é o seu squad?</h2><p>Escolha o time do qual você participa. Se não souber, você pode informar depois.</p><label className="login-label" htmlFor="onboarding-squad">Seu squad</label><select id="onboarding-squad" className="onboarding-select" value={squadId} onChange={e=>setSquadId(e.target.value)} disabled={busy}><option value="">Não sei meu squad — informar depois</option>{lookup?.squads.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select>{!squadId&&<p>Seu cadastro será criado. O acesso às funções do programa será liberado após o administrador vincular seu squad.</p>}</>}
        {step===4&&<><h2>Crie sua senha</h2><p>Estamos quase lá, {lookup?.person?.name??name}!</p>{[{id:'password',label:'Crie sua senha',value:password,set:setPassword},{id:'confirmation',label:'Confirme sua senha',value:confirmation,set:setConfirmation}].map(field=><div key={field.id}><label className="login-label" htmlFor={'onboarding-'+field.id}>{field.label}</label><div className="login-input"><input id={'onboarding-'+field.id} type={visible?'text':'password'} autoComplete="new-password" required minLength={8} maxLength={256} value={field.value} onChange={e=>field.set(e.target.value)} disabled={busy}/>{field.id==='password'&&<button type="button" aria-label={visible?'Ocultar senha':'Mostrar senha'} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>}</div></div>)}<ul className="onboarding-requirements" aria-live="polite">{requirements.map(r=><li key={r.label} className={r.test(password)?'met':''}><Check size={15}/>{r.label}{r.test(password)?' — atendido':''}</li>)}</ul></>}
        </BlurFade></div>
        <div className="login-error" aria-live="polite">{error&&<span role="alert">{error}</span>}</div>
        {!(step===2&&lookup?.person?.completed)&&<Button className="onboarding-cta" type="submit" disabled={busy}>{busy?'Aguarde…':step===4?'Concluir e acessar':'Continuar'}<ArrowRight size={18}/></Button>}
        <button className="onboarding-back" type="button" disabled={busy} onClick={step===4?()=>{setError('');setStep(lookup?.person?2:3)}:back}>Voltar</button>
      </form>}
      <p className="onboarding-login">Já tem acesso? <Link to="/login">Entrar com minha senha</Link></p>
    </div></section>
    <footer className="onboarding-footer"><span>Hyundai Motor Brasil · Production Control</span><span>Construindo resultados, juntos.</span></footer>
  </main>
}
