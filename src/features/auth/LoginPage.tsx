import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { Button } from '../../components/ui/Button'
import { LoadingState } from '../../components/feedback/States'

export default function LoginPage(){
  const {profile,signIn,loading}=useAuth()
  const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  if(loading)return <LoadingState label="Recuperando sessão…"/>
  if(profile)return <Navigate to={profile.role==='SQUAD_MEMBER'?'/ideas':'/dashboard'} replace/>
  const submit=async(event:FormEvent)=>{
    event.preventDefault();if(busy)return
    setBusy(true);setError('')
    try{await signIn(username,password)}
    catch(reason){setError(reason instanceof TypeError?'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.':reason instanceof Error?reason.message:'Não foi possível entrar. Tente novamente.')}
    finally{setBusy(false)}
  }
  return <div className="login-page">
    <section className="login-brand" aria-label="Cost Reduction Program">
      <div className="login-lockup"><img src="/crp-logo-white.png" alt="CR"/><div><strong>Cost Reduction Program</strong><span>Hyundai Motor Brasil — Production Control</span></div></div>
      <div className="login-message"><h1>Ideias que<br/>viram resultado.</h1><p>Uma plataforma integrada para transformar iniciativas de redução de custos em resultados mensuráveis, com colaboração e rastreabilidade.</p></div>
      <div className="login-stats"><div><strong>R$ 15 mi</strong><span>Meta 2026</span></div><div><strong>8</strong><span>Squads</span></div><div><strong>1.006+</strong><span>Ideias históricas</span></div></div>
    </section>
    <section className="login-form-wrap"><form className="login-form" onSubmit={event=>void submit(event)} aria-busy={busy}>
      <h2>Bem-vindo de volta</h2><p>Entre com suas credenciais para acessar o Cost Reduction Program.</p>
      <label className="login-label" htmlFor="login-username">Código HMC</label>
      <div className="login-input"><UserRound size={18} aria-hidden="true"/><input id="login-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} value={username} onChange={event=>setUsername(event.target.value)} placeholder="Digite seu registro Hyundai" disabled={busy}/></div>
      <label className="login-label" htmlFor="login-password">Senha</label>
      <div className="login-input"><LockKeyhole size={18} aria-hidden="true"/><input id="login-password" name="password" type={visible?'text':'password'} autoComplete="current-password" required maxLength={256} value={password} onChange={event=>setPassword(event.target.value)} placeholder="Digite sua senha" disabled={busy}/><button type="button" aria-label={visible?'Ocultar senha':'Mostrar senha'} aria-pressed={visible} onClick={()=>setVisible(!visible)} disabled={busy}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
      <div className="login-error" aria-live="polite">{error&&<span role="alert">{error}</span>}</div>
      <Button type="submit" disabled={busy}>{busy?<LoaderCircle className="login-spinner" size={18}/>:null}{busy?'Entrando…':'Entrar no programa'}<ArrowRight size={18} aria-hidden="true"/></Button>
      <p className="onboarding-login">Primeiro acesso? <Link to="/onboarding">Comece por aqui</Link></p><p className="login-restricted"><LockKeyhole size={13} aria-hidden="true"/>Acesso restrito a usuários autorizados.</p>
    </form></section>
  </div>
}
