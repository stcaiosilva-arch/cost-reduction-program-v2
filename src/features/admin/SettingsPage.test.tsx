import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsPage } from './SettingsPage'
import type { UserRole } from '../../types/auth'

const state=vi.hoisted(()=>({role:'ADMIN' as UserRole,updateProfile:vi.fn(),changePassword:vi.fn()}))
vi.mock('../../app/providers/AuthProvider',()=>({useAuth:()=>({profile:{id:'me',name:'Meu Nome',email:'me@example.com',department:'PC',username:'37110000',role:state.role},updateProfile:state.updateProfile,changePassword:state.changePassword})}))
vi.mock('../../repositories',()=>({activeProviderName:'lan'}))
vi.mock('react-hot-toast',()=>({default:{success:vi.fn()}}))
beforeEach(()=>{vi.resetAllMocks();state.role='ADMIN';state.updateProfile.mockResolvedValue(undefined);state.changePassword.mockResolvedValue(undefined)})
afterEach(cleanup)
function open(){render(<MemoryRouter><SettingsPage/></MemoryRouter>)}
describe('configurações pessoais',()=>{
  it.each(['ADMIN','MANAGER','SQUAD_MEMBER'] as const)('salva dados pessoais para %s e limita dados administrativos',async role=>{
    state.role=role;open()
    expect(Boolean(screen.queryByRole('button',{name:'Dados e provider'}))).toBe(role==='ADMIN')
    fireEvent.change(screen.getByLabelText(/Nome completo/),{target:{value:'Nome Atualizado'}})
    fireEvent.change(screen.getByLabelText('E-mail'),{target:{value:'novo@example.com'}})
    fireEvent.click(screen.getByRole('button',{name:'Salvar perfil'}))
    await waitFor(()=>expect(state.updateProfile).toHaveBeenCalledWith({name:'Nome Atualizado',email:'novo@example.com',department:'PC'}))
    expect(await screen.findByRole('status')).toHaveTextContent('Perfil atualizado')
    expect(screen.getByLabelText('Perfil de acesso')).toHaveAttribute('readonly')
  })
  it('preserva a edição e mostra erro se o servidor recusar',async()=>{
    state.updateProfile.mockRejectedValue(new Error('E-mail já utilizado por outro usuário.'));open()
    fireEvent.click(screen.getByRole('button',{name:'Salvar perfil'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail já utilizado')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue('Meu Nome')
  })
  it('confere a confirmação, envia senha atual e limpa senhas após sucesso',async()=>{
    open();fireEvent.click(screen.getByRole('button',{name:'Senha e segurança'}))
    fireEvent.change(screen.getByLabelText(/Senha atual/),{target:{value:'Antiga123'}})
    fireEvent.change(screen.getByLabelText('Nova senha *'),{target:{value:'Nova1234'}})
    fireEvent.change(screen.getByLabelText(/Confirmar nova senha/),{target:{value:'Diferente'}})
    fireEvent.click(screen.getByRole('button',{name:'Alterar senha'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('confirmação não corresponde')
    expect(state.changePassword).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText(/Confirmar nova senha/),{target:{value:'Nova1234'}})
    fireEvent.click(screen.getByRole('button',{name:'Alterar senha'}))
    expect(await screen.findByRole('status')).toHaveTextContent('Senha alterada')
    expect(state.changePassword).toHaveBeenCalledWith('Antiga123','Nova1234')
    expect(screen.getByLabelText(/Senha atual/)).toHaveValue('')
    expect(screen.getByLabelText('Nova senha *')).toHaveValue('')
  })
})
