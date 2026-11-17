import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Outlet } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MOCK_USERS } from '../../mocks/authMocks'
import type { Profile } from '../../types/domain'
import { AppRouter } from './AppRouter'

const state=vi.hoisted(()=>({role:'ADMIN' as Profile['role'],profiles:[] as Profile[],save:vi.fn(),audit:vi.fn(),reload:vi.fn()}))
vi.mock('../layouts/AppShell',()=>({AppShell:()=> <Outlet/>}))
vi.mock('../providers/AuthProvider',()=>({useAuth:()=>({profile:MOCK_USERS[state.role],loading:false})}))
vi.mock('../providers/DataProvider',()=>({useAppData:()=>({data:{profiles:state.profiles,squads:[{id:'squad-1',name:'Squad Alpha'}]},loading:false,reload:state.reload})}))
vi.mock('../../services/users.service',()=>({saveUser:(...args:unknown[])=>state.save(...args),getUserAudit:(...args:unknown[])=>state.audit(...args)}))
vi.mock('../../repositories',()=>({activeProviderName:'lan'}))
vi.mock('react-hot-toast',()=>({default:{success:vi.fn()}}))

beforeEach(()=>{
  vi.clearAllMocks()
  state.role='ADMIN'
  state.profiles=structuredClone(Object.values(MOCK_USERS))
  state.audit.mockResolvedValue([])
  state.save.mockImplementation(async(input:Profile)=>{
    state.profiles=state.profiles.map(p=>p.id===input.id?{...p,...input}:p)
    return input
  })
})
afterEach(cleanup)

async function openEditor(){
  render(<MemoryRouter initialEntries={['/users']}><AppRouter/></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button',{name:'Abrir Marcos Membro'}, {timeout:30000}))
  fireEvent.click(await screen.findByRole('button',{name:'Editar usuário'}, {timeout:30000}))
  return screen.findByRole('dialog',{name:'Editar usuário'})
}

describe('rotas de gerenciamento de usuários',()=>{
  it.each(['ADMIN','MANAGER','SQUAD_MEMBER'] as const)('abre configurações pessoais pela rota para %s',async role=>{
    state.role=role
    render(<MemoryRouter initialEntries={['/settings']}><AppRouter/></MemoryRouter>)
    expect(await screen.findByRole('heading',{level:1,name:'Configurações'},{timeout:30000})).toBeInTheDocument()
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue(MOCK_USERS[role].name)
    expect(Boolean(screen.queryByRole('button',{name:'Dados e provider'}))).toBe(role==='ADMIN')
  },60000)
  it('abre o editor com o cadastro atual e permite cancelar',async()=>{
    const editor=await openEditor()
    expect(within(editor).getByLabelText(/Nome completo/)).toHaveValue('Marcos Membro')
    expect(within(editor).getByLabelText(/Código HMC/)).toHaveValue('participante')
    expect(within(editor).getByLabelText('Perfil de acesso *')).toHaveValue('SQUAD_MEMBER')
    expect(within(editor).getByLabelText('Squad *')).toHaveValue('squad-1')
    fireEvent.click(within(editor).getByRole('button',{name:'Cancelar'}))
    await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(state.save).not.toHaveBeenCalled()
  },60000)

  it('salva nome, HMC, perfil e status, atualiza o detalhe e reabre os dados salvos',async()=>{
    const editor=await openEditor()
    fireEvent.change(within(editor).getByLabelText(/Nome completo/),{target:{value:'Marcos Atualizado'}})
    fireEvent.change(within(editor).getByLabelText(/Código HMC/),{target:{value:'37999991'}})
    fireEvent.change(within(editor).getByLabelText('Perfil de acesso *'),{target:{value:'MANAGER'}})
    fireEvent.change(within(editor).getByLabelText('Status'),{target:{value:'inactive'}})
    fireEvent.click(within(editor).getByRole('button',{name:'Salvar usuário'}))
    await waitFor(()=>expect(state.save).toHaveBeenCalledWith(expect.objectContaining({id:MOCK_USERS.SQUAD_MEMBER.id,name:'Marcos Atualizado',username:'37999991',role:'MANAGER',programFunction:'Gerência',squadId:'',active:false}),MOCK_USERS.ADMIN))
    await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('heading',{level:1,name:'Marcos Atualizado'})).toBeInTheDocument()
    expect(state.reload).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button',{name:'Editar usuário'}))
    const reopened=screen.getByRole('dialog')
    expect(within(reopened).getByLabelText(/Código HMC/)).toHaveValue('37999991')
    expect(within(reopened).getByLabelText('Status')).toHaveValue('inactive')
  },60000)

  it('mantém o formulário e mostra a mensagem quando o servidor recusa o cadastro',async()=>{
    state.save.mockRejectedValue(new Error('Usuário já cadastrado.'))
    const editor=await openEditor()
    fireEvent.click(within(editor).getByRole('button',{name:'Salvar usuário'}))
    expect(await within(editor).findByRole('alert')).toHaveTextContent('Usuário já cadastrado.')
    expect(within(editor).getByLabelText(/Nome completo/)).toHaveValue('Marcos Membro')
    expect(state.reload).not.toHaveBeenCalled()
  },60000)
})
