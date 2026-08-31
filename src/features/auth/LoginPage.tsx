import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Database, LockKeyhole } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../app/providers/AuthProvider'
import { AnimatedButton } from '../../components/ui/AnimatedButton'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/forms/Fields'

export default function LoginPage(){
  const {profile,loginDemo,signIn,isDemo}=useAuth(),navigate=useNavigate(),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false)
  useEffect(()=>{if(profile)navigate('/dashboard',{replace:true})},[profile,navigate])
  if(profile)return <Navigate to="/dashboard" replace/>
  const submit=async(event:FormEvent)=>{event.preventDefault();setBusy(true);try{await signIn(email,password);navigate('/dashboard')}catch(reason){toast.error(reason instanceof Error?reason.message:'Falha no login.')}finally{setBusy(false)}}
  return <div className="login-page"><section className="login-brand"><div className="login-lockup"><img src="/crp-logo-white.png" alt="Cost Reduction Program"/><div><strong>Cost Reduction Program</strong><span>Hyundai Motor Brasil · Production Control</span></div></div><div className="login-message"><span>Fundação oficial V2</span><h1>Ideias que<br/>viram resultado.</h1><p>Uma camada operacional única para conduzir Squads, aprovações, MBI, MCE e savings com rastreabilidade.</p></div><div className="login-stats"><div><strong>R$ 15 mi</strong><span>Meta 2026</span></div><div><strong>8</strong><span>Squads</span></div><div><strong>1.006+</strong><span>Ideias históricas</span></div></div></section><section className="login-form-wrap"><form className="login-form" onSubmit={(e)=>void submit(e)}><h2>Acesse o programa</h2><p>Entre com sua conta corporativa ou explore o ambiente demonstrativo.</p>{!isDemo&&<><Field label="E-mail corporativo"><Input type="email" required value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="nome@hyundai.com.br"/></Field><div className="mt-3"><Field label="Senha"><Input type="password" required value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="••••••••"/></Field></div><Button className="mt-4" disabled={busy}><LockKeyhole size={15}/>{busy?'Entrando…':'Entrar'}<ArrowRight size={15}/></Button><div className="login-divider">ou</div></>}<div className="demo-box"><Database size={18}/><div><strong>Ambiente de demonstração</strong><span>Dados realistas, persistência local e nenhuma credencial necessária.</span></div></div><AnimatedButton type="button" onClick={()=>{loginDemo();navigate('/dashboard')}}>Entrar como Production Control Admin</AnimatedButton><p className="mt-5 text-center text-[9px] leading-4 text-slate-400">Em produção, a autenticação e as permissões são validadas pelo Supabase Auth e pelas políticas RLS do banco.</p></form></section></div>
}
