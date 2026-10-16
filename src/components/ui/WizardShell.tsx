import { useEffect, useRef, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Save, LoaderCircle } from 'lucide-react'
import './wizard-shell.css'

export interface PageWizardStep { id: string; title: string; description: string }
export function WizardShell({steps,step,title,description,eyebrow,children,summary,onStep,onNext,onSave,saveState,busy,error,nextLabel='Continuar',readOnly=false}:{steps:PageWizardStep[];step:number;title:string;description:string;eyebrow:string;children:ReactNode;summary?:ReactNode;onStep:(step:number)=>void;onNext:()=>void;onSave:()=>void;saveState:string;busy?:boolean;error?:string;nextLabel?:string;readOnly?:boolean}) {
  const heading=useRef<HTMLHeadingElement>(null),reduced=useReducedMotion()
  useEffect(()=>{heading.current?.focus()},[step])
  return <div className="guided-workspace">
    <header className="gw-heading"><div><span className="gw-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div><span className="gw-save" role="status"><Save size={14}/>{saveState}</span></header>
    <nav className="gw-steps" aria-label="Etapas do preenchimento"><ol>{steps.map((s,i)=><li key={s.id}><button type="button" disabled={busy} aria-current={i===step?'step':undefined} onClick={()=>onStep(i)} className={i===step?'active':i<step?'complete':''}><span className="gw-step-number">{i<step?<Check size={16}/>:String(i+1).padStart(2,'0')}</span><span><strong>{s.title}</strong><small>{s.description}</small></span></button></li>)}</ol></nav>
    <div className={`gw-layout ${summary?'':'gw-no-summary'}`}><section className="gw-card"><div className="gw-card-title"><div><span className="gw-eyebrow">ETAPA {step+1} DE {steps.length}</span><h2 ref={heading} tabIndex={-1}>{steps[step].title}</h2><p>{steps[step].description}</p></div><span className="gw-stage-count">{String(step+1).padStart(2,'0')}<small>/{String(steps.length).padStart(2,'0')}</small></span></div>
      <motion.div key={steps[step].id} initial={{opacity:0,y:reduced?0:6}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.18}} className="gw-body"><fieldset disabled={busy||readOnly}>{children}</fieldset></motion.div>
      {error&&<div className="gw-alert" role="alert">{error}</div>}
      <footer className="gw-footer"><button type="button" className="gw-button secondary" disabled={busy||step===0} onClick={()=>onStep(step-1)}><ArrowLeft size={16}/>Voltar</button><div><button type="button" className="gw-save-exit" disabled={busy||readOnly} onClick={onSave}><Save size={15}/>Salvar e sair</button><button type="button" className="gw-button primary" disabled={busy||readOnly} onClick={onNext}>{busy?<LoaderCircle size={17} className="gw-spin"/>:null}{busy?'Processando…':nextLabel}{!busy&&<ArrowRight size={16}/>}</button></div></footer>
    </section>{summary&&<aside className="gw-summary">{summary}</aside>}</div>
  </div>
}
