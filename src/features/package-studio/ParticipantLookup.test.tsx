import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ParticipantLookup } from './ParticipantLookup'
import { searchPackageParticipants, type PackageParticipant } from '../../lib/package/participants'

vi.mock('../../services/studio.service',()=>({studioService:{searchParticipants:async(query:string)=>searchPackageParticipants(query)}}))
afterEach(cleanup)
function Harness(){const[value,setValue]=useState<PackageParticipant>();return <ParticipantLookup value={value} onChange={setValue}/>}
describe('participant combobox',()=>{
  it('suggests names, supports keyboard selection and permits a pending HMC',async()=>{
    render(<Harness/>);const input=screen.getByRole('combobox')
    fireEvent.change(input,{target:{value:'henrique'}})
    await screen.findByRole('option',{name:/Henrique Zandoná Berto/})
    fireEvent.keyDown(input,{key:'Enter'})
    expect(screen.getByLabelText(/Nome do colaborador/)).toHaveValue('Henrique Zandoná Berto')
    expect(screen.getByLabelText(/HMC \/ matrícula/)).toHaveValue('')
    expect(screen.getByLabelText('Área *')).toHaveValue('Materiais KD')
    expect(screen.getByLabelText('Squad *')).toHaveValue('Squad 06')
    expect(screen.getByText(/você pode continuar normalmente/)).toBeVisible()
    fireEvent.change(input,{target:{value:'lucas'}})
    await waitFor(()=>expect(screen.queryByLabelText(/Nome do colaborador/)).not.toBeInTheDocument())
    expect(await screen.findAllByRole('option')).toHaveLength(3)
  })
  it('selects a unique exact HMC and shows Scrum Master',async()=>{
    render(<Harness/>);fireEvent.change(screen.getByRole('combobox'),{target:{value:'37105884'}})
    await waitFor(()=>expect(screen.getByLabelText(/Nome do colaborador/)).toHaveValue('Eric Tadeu Reis'))
    expect(screen.getByLabelText(/HMC \/ matrícula/)).toHaveValue('37105884')
    expect(screen.getByText(/Squad 01 · Logística · Scrum Master/)).toBeVisible()
  })
  it('provides a manual alternative with optional HMC and explicit area/squad',()=>{
    render(<Harness/>);fireEvent.click(screen.getByRole('button',{name:/preencher manualmente/}))
    fireEvent.change(screen.getByLabelText(/Nome do colaborador/),{target:{value:'Pessoa nova'}})
    fireEvent.change(screen.getByLabelText('Área *'),{target:{value:'Logística'}})
    fireEvent.change(screen.getByLabelText('Squad *'),{target:{value:'08'}})
    expect(screen.getByLabelText(/Nome do colaborador/)).toHaveValue('Pessoa nova')
    expect(screen.getByLabelText(/HMC \/ matrícula/)).toHaveValue('')
    expect(screen.getByLabelText('Squad *')).toHaveValue('08')
  })
})
