// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { annualCreditSummary, buildHistoricalIdea, calculateAnnualApproval, emptyIdeaHistory, projectHistoricalSquads, reconcileHistoricalSource, validateRoster } from './historical'
import type { AppSnapshot, Profile } from '../../types/domain'
import type { HistoricalDecision, HistoricalSource, YearRoster } from '../../types/ideaHistory'
import seed from '../../mocks/seedData.json'

const profiles=Array.from({length:6},(_,i)=>({id:`p${i}`,name:`Pessoa ${i}`,email:'',role:'SQUAD_MEMBER',department:'PC',squadId:'squad-1',active:true})) as Profile[]
const row=(n:number,mbi='MBI-1-2026-0001',saving:number|null=90000)=>{const cells: (string|number|boolean|null)[]=Array(28).fill(null);Object.assign(cells,{0:'PC',4:mbi,6:'SQUAD 06',7:'Pessoa 0',8:'Ideia histórica',10:'12345 67890',12:'PARTS',13:'LI3',16:2026,21:saving});return {row:n,cells}}
const source:HistoricalSource={hash:'hash',fileName:'fonte.xlsx',sheet:'COST SAVING IDEAS (ALL)',rows:[row(2),row(3)]}
const snapshot={...seed,profiles,ideas:[]} as unknown as AppSnapshot
const decision:HistoricalDecision={key:'MBI-1-2026-0001',rows:[2,3],title:'Ideia histórica',status:'LI3',type:'Parts',squadId:'squad-1',originSquadId:'squad-6',originYear:2026,annualSaving:90000,savingMethod:'manual_total',responsibleName:'Pessoa 0',reason:'Total repetido conferido com evidência da origem.'}
const resolutions=[{originalName:'Pessoa 0',profileId:'p0',successor:false,reason:'Matrícula conferida'}]
const makeIdea=()=>buildHistoricalIdea(source,decision,resolutions,snapshot,'Admin','2026-11-16T12:00:00Z','idea-1')
const roster=(year:number):YearRoster=>({year,version:`v${year}`,referenceDate:`${year}-01-01`,reason:'Composição completa homologada',memberships:profiles.map((p,i)=>({personId:p.id,squadId:year===2026?'squad-6':`squad-${i<4?1:i===4?2:3}`})),targets:[1,2,3].map(n=>({squadId:`squad-${n}`,value:100000})),actor:'Admin',createdAt:'2026-11-16T12:00:00Z'})
const makeState=()=>({...emptyIdeaHistory(),rosters:[roster(2026),roster(2027)]})
const approve=(overrides:Partial<Parameters<typeof calculateAnnualApproval>[0]>={})=>calculateAnnualApproval({idea:makeIdea(),approvedAt:'2027-02-10',amount:90000,originSquadId:'squad-6',state:makeState(),profiles,actor:'Admin',now:'2027-02-11T12:00:00Z',id:'a1',...overrides})

describe('conciliação histórica',()=>{
  it('agrupa MBI canônico sem somar linhas e preserva desconhecido e rejeição',()=>{
    const result=reconcileHistoricalSource(source,snapshot)
    expect(result.groups).toHaveLength(1);expect(result.groups[0].rows).toEqual([2,3])
    const idea=buildHistoricalIdea({...source,rows:[row(2,'MBI-1-2026-0001',null),row(3,'MBI-1-2026-0001',null)]},{...decision,status:'LI6',annualSaving:null},[],snapshot,'Admin','2026-11-16','i')
    expect(idea.status).toBe('Rejeitadas (LI6)');expect(idea.historical?.annualSaving).toBeNull();expect(idea.expectedSavingKnown).toBe(false);expect(idea.createdAt).toBe('');expect(idea.history).toEqual([])
  })
  it('não funde marcadores inválidos e não descarta linha sem título',()=>{
    const blank=row(4,'W/O');blank.cells[8]=null
    const groups=reconcileHistoricalSource({...source,rows:[row(2,'W/O'),row(3,'W/O'),blank]},snapshot).groups
    expect(groups).toHaveLength(3);expect(groups[2].issues).toContain('Título ausente.')
  })
  it('bloqueia grupo parcial e MBI existente; mantém pendência de responsável ongoing',()=>{
    expect(()=>buildHistoricalIdea(source,{...decision,rows:[2]},resolutions,snapshot,'A','now','i')).toThrow('todas as linhas')
    expect(buildHistoricalIdea(source,decision,[],snapshot,'A','now','i').historical?.decisionReason).toContain('Responsável atual pendente')
    expect(()=>buildHistoricalIdea(source,decision,resolutions,{...snapshot,ideas:[makeIdea()]},'A','now','i')).toThrow('já importado')
  })
  it('preserva autoria e vincula sucessor em campo separado',()=>{
    const idea=buildHistoricalIdea(source,decision,[{...resolutions[0],profileId:'p1',successor:true}],snapshot,'A','now','i')
    expect(idea.creator).toBe('Pessoa 0');expect(idea.owner).toBe('Pessoa 1');expect(idea.historical?.successor?.profileId).toBe('p1')
  })
  it('prioriza nome completo, sugere parcial único e deixa homônimo para seleção',()=>{
    const people=[...profiles,{...profiles[0],id:'p6',name:'Pessoa 0'},{...profiles[0],id:'p7',name:'Felipe de Souza Freire'}]
    const rows=[row(2),row(3,'MBI-1-2026-0002'),row(4,'MBI-1-2026-0003')]
    rows[0].cells[7]='Pessoa 1';rows[1].cells[7]='Felipe Freire';rows[2].cells[7]='Pessoa 0'
    const names=reconcileHistoricalSource({...source,rows},{...snapshot,profiles:people}).names
    expect(names[0].originalName).toBe('Pessoa 1')
    expect(names.find(n=>n.originalName==='Felipe Freire')?.candidates.map(c=>c.id)).toEqual(['p7'])
    expect(names.find(n=>n.originalName==='Pessoa 0')?.candidates.length).toBe(2)
    expect(names.find(n=>n.originalName==='Felipe Freire')?.rows).toEqual([3])
  })
  it('aplica exceção de identidade por linhas do grupo',()=>{
    const idea=buildHistoricalIdea(source,decision,[...resolutions,{originalName:'Pessoa 0',profileId:'p1',rows:[2,3],successor:false,reason:'Homônimo conferido'}],snapshot,'A','now','i')
    expect(idea.historical?.ownerProfileId).toBe('p1')
  })
  it('exige classificação do saving em MBI repetido e confere o total por PN',()=>{
    expect(()=>buildHistoricalIdea(source,{...decision,savingMethod:undefined},resolutions,snapshot,'A','now','i')).toThrow('classifique o saving')
    expect(buildHistoricalIdea(source,{...decision,savingMethod:'repeated_total'},resolutions,snapshot,'A','now','i').partNumbers).toHaveLength(1)
    const split={...source,rows:[row(2,'MBI-1-2026-0001',40000),row(3,'MBI-1-2026-0001',50000)]}
    split.rows[1].cells[10]='PN-2'
    expect(()=>buildHistoricalIdea(split,{...decision,savingMethod:'repeated_total'},resolutions,snapshot,'A','now','i')).toThrow('Total repetido divergente')
    expect(buildHistoricalIdea(split,{...decision,savingMethod:'per_pn_sum'},resolutions,snapshot,'A','now','i').partNumbers).toContain('PN-2')
  })
})

describe('crédito anual 2026–2027',()=>{
  it('divide igualmente por três squads para composição 4+1+1',()=>{
    const approval=approve()
    expect(approval.shares.map(s=>s.amount)).toEqual([30000,30000,30000]);expect(approval.representations).toHaveLength(6)
    const state=makeState();state.approvals.push(approval)
    expect(annualCreditSummary(state,2027).total).toBe(90000);expect(annualCreditSummary(state,2028).total).toBe(0)
  })
  it('reconcilia centavos sem multiplicar o total',()=>{
    expect(approve({amount:100}).shares.map(s=>s.amount)).toEqual([33.34,33.33,33.33])
  })
  it('recalcula o acervo por squad sem repetir o total para cada beneficiário',()=>{
    const idea={...makeIdea(),status:'Aprovadas (LI4)' as const,approvedSaving:90000,annualApproval:approve()}
    const squads=projectHistoricalSquads({...snapshot,ideas:[idea]})
    expect(squads.reduce((sum,s)=>sum+s.saving,0)).toBe(90000)
    expect(squads.filter(s=>s.saving>0).map(s=>s.saving)).toEqual([30000,30000,30000])
  })
  it('substituto também representa integrante desligado; squads repetidos contam uma vez',()=>{
    const state=makeState();state.resolutions.push({originalName:'Pessoa 5',profileId:'p0',successor:true,reason:'Substituição homologada'})
    const people=profiles.map(p=>({...p,active:p.id!=='p5'}))
    const approval=approve({state,profiles:people})
    expect(approval.shares).toHaveLength(2);expect(approval.shares.map(s=>s.amount)).toEqual([45000,45000]);expect(approval.representations[5].representedBy).toBe('p0')
  })
  it('aceita integrante histórico sem criar usuário de acesso',()=>{
    const state=makeState();state.rosters[0].memberships.push({personId:'historical:joao',name:'João Correia',squadId:'squad-6'});state.resolutions.push({originalName:'João Correia',profileId:'p1',successor:true,reason:'Sucessor designado'})
    expect(approve({state}).representations).toHaveLength(7)
  })
  it('vincula substituição por identificador mesmo quando a fonte usa nome abreviado',()=>{
    const state=makeState();state.resolutions.push({originalName:'Nome abreviado da fonte',originalPersonId:'p5',profileId:'p0',successor:true,reason:'Identidade confirmada'})
    expect(approve({state,profiles:profiles.map(p=>({...p,active:p.id!=='p5'}))}).representations[5].representedBy).toBe('p0')
  })
  it('bloqueia destino ausente, origem divergente, data futura, LI1, duplicação e regra não homologada',()=>{
    const state=makeState();state.rosters[1].memberships.pop()
    expect(()=>approve({state})).toThrow('Destino')
    expect(()=>approve({originSquadId:'squad-1'})).toThrow('origem')
    expect(()=>approve({approvedAt:'2027-03-01'})).toThrow('futura')
    expect(()=>approve({idea:{...makeIdea(),status:'Brainstorm (LI1)'}})).toThrow('LI1')
    const approvedState=makeState();approvedState.approvals.push(approve())
    expect(()=>approve({state:approvedState})).toThrow('já possui crédito')
    expect(()=>approve({approvedAt:'2028-01-01',now:'2028-01-02'})).toThrow('2026–2027')
  })
  it('valida vigência, metas e composição duplicada',()=>{
    const r=roster(2026);r.memberships.push(r.memberships[0])
    expect(()=>validateRoster(r,profiles,snapshot.squads)).toThrow('mais de um')
    expect(()=>validateRoster({...roster(2026),referenceDate:'2026-02-30'},profiles,snapshot.squads)).toThrow('referência')
  })
  it('não modifica a ideia ou suas composições ao simular',()=>{
    const idea=makeIdea(),state=makeState(),before=JSON.stringify({idea,state})
    approve({idea,state});expect(JSON.stringify({idea,state})).toBe(before)
  })
})



