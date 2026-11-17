import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HistoricalImportPanel } from './HistoricalImportPanel'
import { emptyIdeaHistory } from '../../lib/import/historical'
import type { IdeaHistoryState, ReconciliationPreview } from '../../types/ideaHistory'
import seed from '../../mocks/seedData.json'

const mocks=vi.hoisted(()=>({rpc:vi.fn(),reload:vi.fn(),encode:vi.fn()}))
vi.mock('../../services/lanTransport',()=>({lanRpc:mocks.rpc,encodeFile:mocks.encode}))
vi.mock('../../app/providers/DataProvider',()=>({useAppData:()=>({data:{...seed,profiles:[{id:'p1',name:'Felipe Freire Ramos',role:'SQUAD_MEMBER',active:true,squadId:'squad-3'}]},reload:mocks.reload})}))
let state:IdeaHistoryState,preview:ReconciliationPreview|null
beforeEach(()=>{state=emptyIdeaHistory();preview=null;mocks.reload.mockReset();mocks.rpc.mockReset();mocks.encode.mockResolvedValue({data:'encoded'});mocks.rpc.mockImplementation(async(method:string)=>method==='history.load'?{state,preview}:null)})
afterEach(cleanup)

describe('revisão histórica na administração',()=>{
  it('envia a fonte somente para preparação, sem importar automaticamente',async()=>{
    render(<HistoricalImportPanel/>);await screen.findByLabelText('Planilha de ideias (.xlsx)')
    await waitFor(()=>expect(screen.getByLabelText('Planilha de ideias (.xlsx)')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Planilha de ideias (.xlsx)'),{target:{files:[new File(['xlsx'],'fonte.xlsx')]}})
    await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('history.stage',{fileName:'fonte.xlsx',data:'encoded',expectedRevision:0}))
    expect(mocks.rpc.mock.calls.some(c=>c[0]==='history.commitGroup')).toBe(false)
    await screen.findByRole('status')
  })
  it('apresenta sugestão sem vincular automaticamente e permite indicar sucessor',async()=>{
    preview={sourceHash:'hash',rowCount:1,groups:[],names:[{originalName:'FELIPE RAMOS',rows:[10],groups:[],squads:[],years:[],candidates:[{id:'p1',name:'Felipe Freire Ramos',exact:false}]}]}
    render(<HistoricalImportPanel/>);await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('history.load'))
    fireEvent.click(screen.getByRole('button',{name:'Pessoas e sucessores'}))
    fireEvent.click(await screen.findByRole('button',{name:'Revisar'}))
    expect(screen.getByLabelText('Participante cadastrado')).toHaveValue('p1')
    fireEvent.change(screen.getByLabelText('Participante cadastrado'),{target:{value:'p1'}})
    fireEvent.click(screen.getByLabelText('É substituto da pessoa original, inclusive no rateio'))
    fireEvent.change(screen.getByLabelText('Justificativa'),{target:{value:'Substituição conferida'}})
    fireEvent.click(screen.getByRole('button',{name:'Homologar vínculo'}))
    await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('history.resolvePerson',{expectedRevision:0,originalName:'FELIPE RAMOS',profileId:'p1',rows:undefined,successor:true,reason:'Substituição conferida'}))
    await screen.findByRole('status')
  })
  it('inicia a apuração do exercício seguinte sem reaproveitar créditos antigos',async()=>{
    render(<HistoricalImportPanel/>);await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('history.load'))
    fireEvent.click(screen.getByRole('button',{name:'Aprovação e crédito anual'}))
    expect(await screen.findByText('0 ideias únicas',{exact:false})).toBeInTheDocument()
    expect(screen.getByRole('button',{name:'Simular aprovação e rateio'})).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:'Confirmar aprovação e rateio'})).not.toBeInTheDocument()
  })
})

