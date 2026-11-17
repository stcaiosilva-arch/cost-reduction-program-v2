import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'
import { lanRequest } from '../services/lanTransport'
import type { Profile } from '../types/domain'
vi.mock('../lib/dataMode',()=>({isLanShared:true,useMockAuth:false}))
vi.mock('../lib/supabase/client',()=>({supabase:null}))
vi.mock('../services/lanTransport',()=>({lanRequest:vi.fn()}))
const profile:Profile={id:'real-user',name:'Usuário Real',username:'usuario',email:'',role:'MANAGER',department:'PC',active:true}
beforeEach(()=>{vi.mocked(lanRequest).mockReset();localStorage.clear()})
afterEach(cleanup)
describe('sessão local autenticada',()=>{
  it('atualiza o perfil da sessão somente após salvar e encaminha troca de senha',async()=>{
    vi.mocked(lanRequest).mockResolvedValueOnce(profile)
    const {result}=renderHook(useAuth,{wrapper:AuthProvider})
    await waitFor(()=>expect(result.current.profile).toEqual(profile))
    const changes={name:'Nome Editado',email:'novo@example.com',department:'Materials'}
    vi.mocked(lanRequest).mockResolvedValueOnce({...profile,...changes})
    await act(()=>result.current.updateProfile(changes))
    expect(lanRequest).toHaveBeenCalledWith('/auth/profile','POST',changes)
    expect(result.current.profile).toEqual({...profile,...changes})
    expect(result.current.user).toEqual({...profile,...changes})
    vi.mocked(lanRequest).mockRejectedValueOnce(new Error('Falha ao salvar'))
    await act(async()=>{await expect(result.current.updateProfile({...changes,name:'Não salvo'})).rejects.toThrow('Falha ao salvar')})
    expect(result.current.profile?.name).toBe('Nome Editado')
    vi.mocked(lanRequest).mockResolvedValueOnce(null)
    await act(()=>result.current.changePassword('atual123','nova1234'))
    expect(lanRequest).toHaveBeenCalledWith('/auth/password','POST',{currentPassword:'atual123',newPassword:'nova1234'})
  })
  it('inicia sem acesso e não permite entrada demonstrativa nem troca de papel',async()=>{
    vi.mocked(lanRequest).mockResolvedValue(null)
    const {result}=renderHook(useAuth,{wrapper:AuthProvider})
    await waitFor(()=>expect(result.current.loading).toBe(false))
    act(()=>{result.current.loginDemo();result.current.switchRole('ADMIN')})
    expect(result.current.profile).toBeNull();expect(result.current.hasPermission('canManageUsers')).toBe(false)
  })
  it('restaura o perfil pelo cookie, sem sessão no localStorage',async()=>{
    vi.mocked(lanRequest).mockResolvedValue(profile)
    const {result}=renderHook(useAuth,{wrapper:AuthProvider})
    await waitFor(()=>expect(result.current.profile).toEqual(profile))
    expect(lanRequest).toHaveBeenCalledWith('/auth/session');expect(localStorage.length).toBe(0)
    expect(result.current.hasPermission('canManageUsers')).toBe(false)
  })
  it('envia credenciais ao servidor, faz logout e trata expiração',async()=>{
    vi.mocked(lanRequest).mockResolvedValueOnce(null).mockResolvedValueOnce(profile).mockResolvedValueOnce(null)
    const {result}=renderHook(useAuth,{wrapper:AuthProvider})
    await waitFor(()=>expect(result.current.loading).toBe(false))
    await act(()=>result.current.signIn('usuario','senha-segura'))
    expect(lanRequest).toHaveBeenCalledWith('/auth/login','POST',{username:'usuario',password:'senha-segura'})
    expect(result.current.profile).toEqual(profile)
    await act(()=>result.current.signOut())
    expect(lanRequest).toHaveBeenCalledWith('/auth/logout','POST',{});expect(result.current.profile).toBeNull()
    vi.mocked(lanRequest).mockResolvedValueOnce(profile)
    await act(()=>result.current.signIn('usuario','senha-segura'))
    act(()=>window.dispatchEvent(new Event('crp-session-expired')))
    expect(result.current.profile).toBeNull()
  })
})
