import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotificationsPage } from './AdminPages'
const state=vi.hoisted(()=>({markRead:vi.fn().mockResolvedValue(undefined)}))
vi.mock('../../app/providers/DataProvider',()=>({useAppData:()=>({loading:false,markNotificationsRead:state.markRead,data:{notifications:[{id:'new-member',title:'Novo membro registrado',message:'Pessoa Nova criou uma conta.',type:'info',date:'2026-11-16T12:00:00Z',read:false,audience:'ADMIN',href:'/users'}]}})}))
afterEach(cleanup)
describe('notificação de novo cadastro',()=>{
  it('abre o gerenciamento de usuários ao clicar no aviso',async()=>{
    render(<MemoryRouter initialEntries={['/notifications']}><Routes><Route path="/notifications" element={<NotificationsPage/>}/><Route path="/users" element={<h1>Gerenciamento de usuários</h1>}/></Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button',{name:/Novo membro registrado/}))
    expect(await screen.findByRole('heading',{name:'Gerenciamento de usuários'})).toBeInTheDocument()
    expect(state.markRead).toHaveBeenCalledWith(['new-member'])
  })
})
