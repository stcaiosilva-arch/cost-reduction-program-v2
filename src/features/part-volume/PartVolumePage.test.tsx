import { beforeEach,describe,it,expect,vi } from 'vitest'
import { fireEvent,render,screen,waitFor,cleanup } from '@testing-library/react'
import PartVolumePage from './PartVolumePage'
import { useAuth } from '../../app/providers/AuthProvider'
import { dataService } from '../../services'
import { partVolumeDemo } from '../../mocks/part-volume'
import { calculatePartAnnualVolume } from '../../lib/part-volume/calculations'
vi.mock('../../app/providers/AuthProvider',()=>({useAuth:vi.fn()}))
vi.mock('../../services',()=>({dataService:{getPartVolumeCatalog:vi.fn(),searchPartVolumeParts:vi.fn(),calculatePartAnnualVolume:vi.fn()}}))
const profile={id:'viewer',name:'Viewer',email:'viewer@example.com',role:'MANAGER' as const,department:'PC',active:true}
const [ppl,bp]=partVolumeDemo()
const result=()=>calculatePartAnnualVolume({part:ppl.parts[0],configurations:ppl.configurations,applications:ppl.applications,businessPlan:bp.businessPlan,imports:[ppl.job,bp.job],rules:[]},2026)
beforeEach(()=>{
  cleanup();vi.clearAllMocks()
  vi.mocked(useAuth).mockReturnValue({profile,user:null,loading:false,isDemo:true,loginDemo:vi.fn(),signIn:vi.fn(),signOut:vi.fn(),updateProfile:vi.fn(),changePassword:vi.fn(),switchRole:vi.fn(),hasRole:vi.fn(),hasPermission:vi.fn()})
  vi.mocked(dataService.getPartVolumeCatalog).mockResolvedValue({years:[2026],rules:[],imports:[ppl.job,bp.job]})
  vi.mocked(dataService.searchPartVolumeParts).mockResolvedValue(ppl.parts)
  vi.mocked(dataService.calculatePartAnnualVolume).mockResolvedValue(result())
})
async function search(query='2827007BE0') {fireEvent.change(screen.getByLabelText('Part Number / P/NO'),{target:{value:query}});fireEvent.click(screen.getByRole('button',{name:'Search'}))}
describe('Part Volume workspace',()=>{
  it('viewer searches exact PN and sees demand, audit and monthly values without editing controls',async()=>{
    render(<PartVolumePage/>);await search()
    await waitFor(()=>expect(screen.getByTestId('annual-part-volume')).toHaveTextContent('13.214'))
    expect(screen.getByText('Confidence: EXACT')).toBeInTheDocument();expect(screen.queryByText('Importar PPL / Business Plan')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('How was this calculated?'));expect(screen.getByText('Application summary · PPL')).toBeInTheDocument()
  })
  it('no part found is distinct from zero',async()=>{
    vi.mocked(dataService.searchPartVolumeParts).mockResolvedValue([]);render(<PartVolumePage/>);await search('UNKNOWN')
    await screen.findByText('Nenhum Part Number encontrado na PPL atual.');expect(screen.queryByTestId('annual-part-volume')).not.toBeInTheDocument()
  })
  it('suggestions and normalized search collisions require user selection',async()=>{
    vi.mocked(dataService.searchPartVolumeParts).mockResolvedValue([ppl.parts[0],{...ppl.parts[0],id:'2827 007BE0',partNumber:'2827 007BE0'}])
    render(<PartVolumePage/>);await search();await screen.findByText(/Selecione um PN/)
    expect(dataService.calculatePartAnnualVolume).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button',{name:/28270 07BE0 · INTERCOOLER/}));await screen.findByTestId('annual-part-volume')
  })
  it('shows service errors and does not present a false result',async()=>{
    vi.mocked(dataService.calculatePartAnnualVolume).mockRejectedValue(new Error('Falha de leitura BP'))
    render(<PartVolumePage/>);await search();await screen.findByRole('alert');expect(screen.getByRole('alert')).toHaveTextContent('Falha de leitura BP')
    expect(screen.queryByTestId('annual-part-volume')).not.toBeInTheDocument()
  })
  it.each(['AMBIGUOUS','UNRESOLVED','NO_MATCH','ESTIMATED'] as const)('renders %s without substituting zero',async(confidence)=>{
    const r={...result(),confidence,annualPartVolume:confidence==='ESTIMATED'?2642.8:null,warnings:['Revisar origem e granularidade']}
    vi.mocked(dataService.calculatePartAnnualVolume).mockResolvedValue(r);render(<PartVolumePage/>);await search()
    await screen.findByText(`Confidence: ${confidence}`)
    expect(screen.getByTestId('annual-part-volume')).toHaveTextContent(confidence==='ESTIMATED'?'2.642,8':'Não resolvido')
  })
  it('does not publish stale calculations after the query changes',async()=>{
    let finish!:(value:ReturnType<typeof result>)=>void
    vi.mocked(dataService.calculatePartAnnualVolume).mockImplementation(()=>new Promise(resolve=>{finish=resolve}))
    render(<PartVolumePage/>);await search();await waitFor(()=>expect(dataService.calculatePartAnnualVolume).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Part Number / P/NO'),{target:{value:'OTHER'}});finish(result())
    await waitFor(()=>expect(screen.queryByTestId('annual-part-volume')).not.toBeInTheDocument())
  })
  it('shows the actual share factor in an estimated calculation audit',async()=>{
    const source=partVolumeDemo(),configuration={...source[0].configurations[0],trim:'Platinum'}
    const r=calculatePartAnnualVolume({part:source[0].parts[0],configurations:[configuration],applications:source[0].applications.slice(0,1),businessPlan:source[1].businessPlan,
      imports:[{...source[0].job,coverageComplete:false},source[1].job],rules:[{id:'share',kind:'share',dimension:'trim',sourceValue:'Platinum',normalizedValue:'',targetValue:'',share:.2,active:true,priority:0,notes:'Approved trim share',updatedAt:'2026'}]},2026)
    vi.mocked(dataService.calculatePartAnnualVolume).mockResolvedValue(r);render(<PartVolumePage/>);await search()
    await screen.findByText('Confidence: ESTIMATED');expect(screen.getByRole('columnheader',{name:'Share'})).toBeInTheDocument()
    fireEvent.click(screen.getByText('How was this calculated?'));expect(screen.getByText(/× 0,2 \(share\) = 2.293,4/)).toBeInTheDocument()
  })
})
