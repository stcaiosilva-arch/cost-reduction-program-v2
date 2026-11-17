import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Database, KeyRound, Save, UploadCloud, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../app/providers/AuthProvider'
import { activeProviderName } from '../../repositories'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/forms/Fields'

export function SettingsPage(){
  const {profile,updateProfile,changePassword}=useAuth()
  const navigate=useNavigate()
  const [section,setSection]=useState('general')
  const [name,setName]=useState(profile?.name??'')
  const [email,setEmail]=useState(profile?.email??'')
  const [department,setDepartment]=useState(profile?.department??'')
  const [currentPassword,setCurrentPassword]=useState('')
  const [newPassword,setNewPassword]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  if(!profile)return null
  const sections=[['general','Meu perfil',UserRound],['security','Senha e segurança',KeyRound],...(profile.role==='ADMIN'?[['data','Dados e provider',Database] as const]:[])] as const
  async function save(event:FormEvent){
    event.preventDefault()
    if(busy)return
    setError('');setSuccess('')
    if(section==='security'&&newPassword!==confirmation){setError('A confirmação não corresponde à nova senha.');return}
    setBusy(true)
    try{
      if(section==='general')await updateProfile({name:name.trim(),email:email.trim(),department:department.trim()})
      else {await changePassword(currentPassword,newPassword);setCurrentPassword('');setNewPassword('');setConfirmation('')}
      const message=section==='general'?'Perfil atualizado com sucesso.':'Senha alterada. As outras sessões da sua conta foram encerradas.'
      setSuccess(message);toast.success(message)
    }catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível salvar. Tente novamente.')}
    finally{setBusy(false)}
  }
  return <>
    <PageHeader eyebrow="Minha conta" title="Configurações" description="Atualize suas informações pessoais e sua senha de acesso."/>
    <div className="settings-grid">
      <Card className="settings-nav">{sections.map(([id,label,Icon])=><button key={id} disabled={busy} className={section===id?'active':''} onClick={()=>{setSection(id);setError('');setSuccess('')}}><span className="flex items-center gap-2"><Icon size={15}/>{label}</span></button>)}</Card>
      <div className="min-w-0">
        {section==='data'&&profile.role==='ADMIN'?<Card>
          <CardHeader title="Provider de dados" subtitle="Conexão centralizada do aplicativo"/>
          <p className="text-sm text-slate-600">{activeProviderName==='lan'?'Servidor LAN compartilhado':activeProviderName==='mock'?'Mock + IndexedDB':'Supabase conectado'}</p>
          <Button className="mt-3" onClick={()=>navigate('/data-import')}><UploadCloud size={15}/>Abrir importação de dados</Button>
        </Card>:<Card><form onSubmit={save}>
          <CardHeader title={section==='general'?'Informações pessoais':'Alterar senha'} subtitle={section==='general'?'Seus dados são salvos no servidor e usados em toda a aplicação.':'Informe sua senha atual para confirmar a alteração. A nova senha deve ter entre 7 e 256 caracteres.'}/>
          <fieldset disabled={busy} className="form-grid">
            {section==='general'?<>
              <Field label="Nome completo" required><Input autoComplete="name" required minLength={3} maxLength={150} value={name} onChange={e=>setName(e.target.value)}/></Field>
              <Field label="E-mail"><Input type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></Field>
              <Field label="Área / departamento"><Input maxLength={150} value={department} onChange={e=>setDepartment(e.target.value)}/></Field>
              <Field label="Usuário / código HMC"><Input value={profile.username??''} readOnly/></Field>
              <Field label="Perfil de acesso"><Input value={profile.role==='ADMIN'?'Administrador':profile.role==='MANAGER'?'Gerência':'Membro da equipe'} readOnly/></Field>
            </>:<>
              <Field label="Senha atual" required><Input type="password" autoComplete="current-password" required maxLength={256} value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/></Field>
              <Field label="Nova senha" required><Input type="password" autoComplete="new-password" required minLength={7} maxLength={256} value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></Field>
              <Field label="Confirmar nova senha" required><Input type="password" autoComplete="new-password" required minLength={7} maxLength={256} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></Field>
            </>}
          </fieldset>
          {section==='general'&&<p className="mt-3 text-xs text-slate-500">Usuário, perfil de acesso e vínculo com o squad são gerenciados pelo administrador.</p>}
          {error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
          {success&&<p role="status" className="mt-3 text-sm text-emerald-700">{success}</p>}
          <Button className="mt-4" type="submit" disabled={busy}><Save size={15}/>{busy?'Salvando...':section==='general'?'Salvar perfil':'Alterar senha'}</Button>
        </form></Card>}
      </div>
    </div>
  </>
}
