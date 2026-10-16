import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Idea } from '../../types/domain'
import type { MceState } from '../../types/mce'
import { generateForecasts } from '../../lib/mce/calculations'
import McePage from './McePage'

const idea=(id:string,title:string,squadId='s1')=>({id,title,mbiId:`MBI-${id}`,description:'',category:'',type:'Process',status:'Implementadas (LI5)',squadId,department:'PC',owner:'Ana',creator:'Ana',expectedSaving:12000,approvedSaving:12000,forecastSaving:0,actualSaving:0,createdAt:'2026-01-01',plannedImplementation:'2026-01-01',actualImplementation:'2026-02-06',validation:'',priority:'Média',risk:'Baixo',tags:[],comments:0,attachments:0,history:[]} as Idea)
const ideas=[idea('i1','Ideia sem configuração'),idea('i2','Ideia configurada','s2')]
const configuration={ideaId:'i2',method:'volume' as const,annualSaving:12000,annualVolume:1200,epiDate:'2026-02-06',bpYear:2026,monthlyVolumes:Array(12).fill(100),monthlyValues:Array(12).fill(0),mismatchReason:'',notes:''}
const baseState:MceState={configurations:[configuration],forecasts:generateForecasts(configuration),actuals:[],closures:[],events:[]}
const mocks=vi.hoisted(()=>({manager:true,state:null as MceState|null,configure:vi.fn(),reload:vi.fn(),saveMonth:vi.fn(),reopen:vi.fn()}))

vi.mock('../../app/providers/DataProvider',()=>({useAppData:()=>({data:{ideas,squads:[{id:'s1',name:'Squad 1'},{id:'s2',name:'Squad 2'}]},loading:false,error:''})}))
vi.mock('./useMce',()=>({useMce:()=>({state:mocks.state!,loading:false,error:'',reload:mocks.reload,manager:mocks.manager,configure:mocks.configure,saveMonth:mocks.saveMonth,reopen:mocks.reopen,actorKey:'actor'})}))
vi.mock('@coreui/react-data-grid',()=>({CDataGrid:({items,columns}:{items:Array<Record<string,unknown>>;columns:Array<{key:string;render?:(row:Record<string,unknown>)=>React.ReactNode}>})=><div data-testid="grid">{items.map(row=><div key={String(row.id)}>{columns[0].render?.(row)}</div>)}</div>}))
vi.mock('recharts',()=>({ResponsiveContainer:({children}:{children:React.ReactNode})=><div>{children}</div>,ComposedChart:({children}:{children:React.ReactNode})=><div>{children}</div>,Bar:()=>null,Line:()=>null,CartesianGrid:()=>null,Legend:()=>null,Tooltip:()=>null,XAxis:()=>null,YAxis:()=>null}))

describe('McePage',()=>{
  beforeEach(()=>{mocks.state=structuredClone(baseState);mocks.manager=true})
  afterEach(()=>{cleanup();vi.clearAllMocks()})
  const view=(path='/mce/forecast')=>render(<MemoryRouter initialEntries={[path]}><McePage/></MemoryRouter>)

  it('opens an unconfigured idea from detail with that same idea preselected',()=>{
    view()
    fireEvent.click(screen.getByRole('button',{name:/Ideia sem configuração/i}))
    expect(screen.getByRole('dialog')).toHaveTextContent('Ideia ainda não configurada')
    fireEvent.click(screen.getByRole('button',{name:/Configurar \/ revisar BP/i}))
    expect(screen.getByLabelText('Ideia / MBI')).toHaveValue('i1')
    expect(screen.getByLabelText('Ideia / MBI')).toBeDisabled()
  })

  it('filters the matrix by squad and displays carry over',()=>{
    view()
    fireEvent.change(screen.getByLabelText('Squad'),{target:{value:'s2'}})
    expect(screen.queryByRole('button',{name:/Ideia sem configuração/i})).not.toBeInTheDocument()
    expect(screen.getByRole('button',{name:/Ideia configurada/i})).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Visão da matriz'),{target:{value:'carry'}})
    expect(screen.getByText(/Carry over →/)).toBeInTheDocument()
  })

  it('keeps consultation users read-only',()=>{
    mocks.manager=false
    view('/mce/actual')
    expect(screen.getByText(/Modo consulta/i)).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:/Configurar ideia/i})).not.toBeInTheDocument()
    expect(screen.queryByRole('button',{name:/Iniciar \/ retomar fechamento/i})).not.toBeInTheDocument()
  })
})
