import { useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { useAppData } from '../../app/providers/DataProvider'
import { MOCK_USERS, ROLE_LABELS } from '../../mocks/authMocks'
import { isLanShared, useMockAuth } from '../../lib/dataMode'
import type { UserRole } from '../../types/auth'
const colors:Record<UserRole,string>={ADMIN:'bg-purple-100 text-purple-900',SQUAD_MEMBER:'bg-amber-100 text-amber-900',MANAGER:'bg-blue-100 text-blue-900'}
export function DevRoleSwitcher(){
  const {profile,switchRole}=useAuth()
  const {resetTestData}=useAppData()
  const [collapsed,setCollapsed]=useState(false)
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState(false)
  if(isLanShared||!useMockAuth||!profile)return null
  async function reset(){setBusy(true);try{await resetTestData('LIMPAR DADOS DE TESTE');setConfirm(false)}catch(error){toast.error(error instanceof Error?error.message:'Falha ao restaurar banco.')}finally{setBusy(false)}}
  return <aside aria-label="Perfis do sandbox" className="fixed bottom-4 right-4 z-50 max-h-[90vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-slate-300 bg-white text-slate-900 shadow-2xl">
    <button className="flex w-full items-center justify-between bg-slate-900 px-4 py-3 text-left text-xs font-bold text-white" aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}><span>{isLanShared?'SANDBOX LAN MODE':'SANDBOX MOCK AUTH'}</span><span>{collapsed?'+':'−'}</span></button>
    {!collapsed&&<div className="space-y-3 p-4"><div><strong>{profile.name}</strong><p className="text-xs text-slate-500">{profile.squadId||'Todos os Squads'}</p><span className={`rounded px-2 py-1 text-xs ${colors[profile.role]}`}>{profile.role}</span></div>
      <div className="grid gap-1" role="group" aria-label="Alternar perfil">{(Object.keys(MOCK_USERS) as UserRole[]).map(role=><button key={role} aria-pressed={role===profile.role} className={`rounded border px-3 py-2 text-left text-xs ${role===profile.role?'border-blue-600 bg-blue-50 font-bold':'border-slate-200 hover:bg-slate-50'}`} onClick={()=>{switchRole(role);setConfirm(false)}}>{ROLE_LABELS[role]} · {role}</button>)}</div>
      {isLanShared&&profile.role==='ADMIN'&&(confirm?<div className="space-y-2 text-xs"><p>Restaurar os exemplos para todos os computadores? As alteracoes do sandbox serao removidas.</p><button disabled={busy} className="rounded bg-red-700 px-3 py-2 text-white" onClick={()=>void reset()}>{busy?'Restaurando...':'Confirmar reset'}</button><button disabled={busy} className="ml-2" onClick={()=>setConfirm(false)}>Cancelar</button></div>:<button className="w-full rounded border border-red-300 px-3 py-2 text-xs text-red-800" onClick={()=>setConfirm(true)}>Resetar Banco de Teste</button>)}
      <p className="text-xs text-slate-500">Perfil salvo somente neste navegador. Autenticacao simulada para testes.</p>
    </div>}
  </aside>
}
