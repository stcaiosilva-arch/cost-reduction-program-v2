import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UsersPage } from './UsersManagement'
import { MOCK_USERS } from '../../mocks/authMocks'

const state=vi.hoisted(()=>({role:'ADMIN',save:vi.fn(),reload:vi.fn()}))
vi.mock('../../app/providers/AuthProvider',()=>({useAuth:()=>({profile:MOCK_USERS[state.role as keyof typeof MOCK_USERS]})}))
vi.mock('../../app/providers/DataProvider',()=>({useAppData:()=>({data:{profiles:Object.values(MOCK_USERS),squads:[{id:'squad-1',name:'Squad Alpha'}]},loading:false,reload:state.reload})}))
vi.mock('../../services/users.service',()=>({saveUser:(...args:unknown[])=>state.save(...args)}))
vi.mock('../../repositories',()=>({activeProviderName:'lan'}))
beforeEach(()=>{state.role='ADMIN';vi.clearAllMocks();state.save.mockImplementation(async input=>({...input,id:input.id??'new'}))})
afterEach(cleanup)
describe('Gerenciamento de Usuários',()=>{
  it('altera a função e o status diretamente nos chips e atualiza os valores após salvar',async()=>{
    render(<MemoryRouter><UsersPage/></MemoryRouter>)
    fireEvent.change(screen.getByRole('combobox',{name:'Função de Marcos Membro'}),{target:{value:'Scrum Master'}})
    await waitFor(()=>expect(state.save).toHaveBeenCalledWith(expect.objectContaining({id:MOCK_USERS.SQUAD_MEMBER.id,role:'SQUAD_MEMBER',programFunction:'Scrum Master',squadId:'squad-1'}),MOCK_USERS.ADMIN))
    await waitFor(()=>expect(screen.getByRole('combobox',{name:'Função de Marcos Membro'})).toBeEnabled())
    expect(screen.getByRole('combobox',{name:'Função de Marcos Membro'})).toHaveValue('Scrum Master')
    fireEvent.change(screen.getByRole('combobox',{name:'Status de Marcos Membro'}),{target:{value:'inactive'}})
    await waitFor(()=>expect(state.save).toHaveBeenLastCalledWith(expect.objectContaining({active:false,programFunction:'Scrum Master'}),MOCK_USERS.ADMIN))
    await waitFor(()=>expect(screen.getByRole('combobox',{name:'Status de Marcos Membro'})).toHaveValue('inactive'))
    expect(state.reload).toHaveBeenCalledTimes(2)
  })
  it('preserva o chip anterior quando o servidor recusa uma alteração',async()=>{
    state.save.mockRejectedValue(new Error('Acesso negado.'))
    render(<MemoryRouter><UsersPage/></MemoryRouter>)
    fireEvent.change(screen.getByRole('combobox',{name:'Status de Marcos Membro'}),{target:{value:'inactive'}})
    expect(await screen.findByRole('alert')).toHaveTextContent('Acesso negado.')
    expect(screen.getByRole('combobox',{name:'Status de Marcos Membro'})).toHaveValue('active')
    expect(state.reload).not.toHaveBeenCalled()
  })
  it('protege o próprio admin e solicita um squad ao converter gerência para membro',async()=>{
    render(<MemoryRouter><UsersPage/></MemoryRouter>)
    expect(screen.getByRole('combobox',{name:'Perfil de Ana Administradora'})).toBeDisabled()
    expect(screen.getByRole('combobox',{name:'Status de Ana Administradora'})).toBeDisabled()
    fireEvent.change(screen.getByRole('combobox',{name:'Perfil de Vera Gerência'}),{target:{value:'SQUAD_MEMBER'}})
    expect(screen.getByRole('dialog',{name:'Editar usuário'})).toBeInTheDocument()
    expect(screen.getByLabelText('Perfil de acesso *')).toHaveValue('SQUAD_MEMBER')
    expect(screen.getByLabelText('Squad *')).toHaveValue('')
    expect(state.save).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Squad *'),{target:{value:'squad-1'}})
    fireEvent.click(screen.getByRole('button',{name:'Salvar usuário'}))
    await waitFor(()=>expect(state.save).toHaveBeenCalledWith(expect.objectContaining({id:MOCK_USERS.MANAGER.id,role:'SQUAD_MEMBER',programFunction:'Squad Member',squadId:'squad-1'}),MOCK_USERS.ADMIN))
  })
  it('cadastra participante com função separada, usuário e email opcional',async()=>{
    render(<MemoryRouter><UsersPage/></MemoryRouter>)
    fireEvent.click(screen.getByRole('button',{name:'Cadastrar usuário'}))
    fireEvent.change(screen.getByLabelText(/Nome completo/),{target:{value:'João da Silva'}})
    fireEvent.change(screen.getByRole('textbox',{name:/Código HMC/}),{target:{value:'37999991'}})
    fireEvent.change(screen.getByLabelText('Função no programa'),{target:{value:'Scrum Master'}})
    fireEvent.change(screen.getByLabelText(/^Squad \*/),{target:{value:'squad-1'}})
    fireEvent.click(screen.getByRole('button',{name:'Salvar usuário'}))
    await waitFor(()=>expect(state.save).toHaveBeenCalledWith(expect.objectContaining({username:'37999991',role:'SQUAD_MEMBER',programFunction:'Scrum Master',squadId:'squad-1',email:''}),MOCK_USERS.ADMIN))
    expect(state.reload).toHaveBeenCalled()
  })
  it('restringe o acesso aos administradores',()=>{
    state.role='MANAGER';render(<MemoryRouter><UsersPage/></MemoryRouter>)
    expect(screen.getByText('Área exclusiva do ADMIN.')).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:'Cadastrar usuário'})).not.toBeInTheDocument()
  })
  it('filtra os cadastros por nome e perfil',()=>{
    render(<MemoryRouter><UsersPage/></MemoryRouter>)
    fireEvent.change(screen.getByPlaceholderText('Nome, usuário ou e-mail'),{target:{value:'marcos'}})
    expect(screen.getByText('Marcos Membro')).toBeInTheDocument()
    expect(screen.queryByText('Ana Administradora')).not.toBeInTheDocument()
  })
})
