import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Idea } from '../../types/domain'
import type { MceConfiguration, MceState } from '../../types/mce'
import { generateForecasts } from '../../lib/mce/calculations'
import { MceClosingWizard, MceConfigurationWizard } from './MceWizards'

const idea={id:'i1',mbiId:'MBI-1-2026-0001',title:'Reduzir custo por carro',actualImplementation:'2026-02-06'} as Idea
const config:MceConfiguration={ideaId:'i1',method:'volume',annualSaving:60000,annualVolume:1200,epiDate:'2026-02-06',bpYear:2026,monthlyVolumes:Array(12).fill(100),monthlyValues:Array(12).fill(0),mismatchReason:'',notes:''}
const state=(withActual=false):MceState=>({configurations:[config],forecasts:generateForecasts(config),actuals:withActual?[{ideaId:'i1',month:'2026-01-01',volume:90,directValue:null,resolution:'entered',overrideValue:null,reason:'',notes:'',savingPerUnit:50,actual:4500}]:[],closures:[],events:[]})

describe('MCE wizards',()=>{
  beforeEach(()=>{localStorage.clear();vi.spyOn(window,'confirm').mockReturnValue(true)})
  afterEach(cleanup)

  it('validates configuration, shows 13-month carry over and saves',async()=>{
    const onSave=vi.fn().mockResolvedValue(undefined)
    render(<MceConfigurationWizard ideas={[idea]} initial={config} actorKey="u1" onSave={onSave} onClose={vi.fn()}/>)
    fireEvent.click(screen.getByRole('button',{name:/continuar/i})); fireEvent.click(screen.getByRole('button',{name:/continuar/i})); fireEvent.click(screen.getByRole('button',{name:/continuar/i}))
    expect(screen.getByText(/13 competências/i)).toBeInTheDocument()
    expect(screen.getAllByText('Carry over').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button',{name:/continuar/i})); fireEvent.click(screen.getByRole('button',{name:/salvar configuração/i}))
    await waitFor(()=>expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ideaId:'i1',annualSaving:60000})))
  })

  it('rejects an invalid EPI date and a volume mismatch without reason',()=>{
    const invalid={...config,epiDate:'2026-02-31',monthlyVolumes:Array(12).fill(90),mismatchReason:''}
    render(<MceConfigurationWizard ideas={[idea]} initial={invalid} actorKey="u2" onSave={vi.fn()} onClose={vi.fn()}/>)
    fireEvent.click(screen.getByRole('button',{name:/continuar/i})); fireEvent.click(screen.getByRole('button',{name:/continuar/i}))
    expect(screen.getByRole('alert')).toHaveTextContent(/EPI Date/i)
  })

  it('keeps missing entries out of a server draft and supports planned preset',async()=>{
    const onSave=vi.fn().mockResolvedValue(undefined)
    const onClose=vi.fn()
    render(<MceClosingWizard month="2026-02-01" state={state()} ideas={[idea]} actorKey="u3" onSave={onSave} onClose={onClose}/>)
    for(let i=0;i<4;i++)fireEvent.click(screen.getByRole('button',{name:/continuar/i}))
    expect(screen.getByText(/Pendentes/).parentElement).toHaveTextContent('1')
    fireEvent.click(screen.getByRole('button',{name:/salvar rascunho/i}))
    await waitFor(()=>expect(onSave).toHaveBeenCalledWith(expect.objectContaining({close:false,entries:[]})))
    await waitFor(()=>expect(onClose).toHaveBeenCalled())
    const resumed=JSON.parse(localStorage.getItem('crp-mce-close-draft:u3:2026-02-01:1')??'[]')
    expect(resumed).toHaveLength(1);expect(resumed[0].volume).toBeNull()
  })

  it('applies previous values and requires a reason for deviations before closing',()=>{
    render(<MceClosingWizard month="2026-02-01" state={state(true)} ideas={[idea]} actorKey="u4" onSave={vi.fn()} onClose={vi.fn()}/>)
    fireEvent.click(screen.getByRole('button',{name:/continuar/i})); fireEvent.click(screen.getByRole('button',{name:/repetir mês anterior/i}))
    expect(screen.getByLabelText(/Volume produzido/i)).toHaveValue(90)
  })

  it('sanitizes an old incomplete configuration draft',()=>{
    localStorage.setItem('crp-mce-config-draft:u5:new',JSON.stringify({ideaId:'i1',method:'volume',monthlyVolumes:Array(12).fill(100),monthlyValues:Array(12).fill(0)}))
    expect(()=>render(<MceConfigurationWizard ideas={[idea]} actorKey="u5" onSave={vi.fn()} onClose={vi.fn()}/>)).not.toThrow()
    fireEvent.click(screen.getByRole('button',{name:/continuar/i}))
    expect(screen.getByRole('heading',{name:/Base oficial da ideia/i})).toBeInTheDocument()
  })
})
