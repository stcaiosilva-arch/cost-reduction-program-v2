import type { AppSnapshot, Idea, IdeaStatus, Profile } from '../../types/domain'
import type { AnnualApproval, HistoricalDecision, HistoricalSource, IdeaHistoryState, PersonResolution, ReconciliationPreview, YearRoster } from '../../types/ideaHistory'

export const historicalStatuses: Record<string, IdeaStatus> = {
  LI1: 'Brainstorm (LI1)', LI2: 'Registrada (LI2)', LI3: 'Com Saving Estimado (LI3)',
  LI4: 'Aprovadas (LI4)', LI5: 'Implementadas (LI5)', LI6: 'Rejeitadas (LI6)',
}
export const emptyIdeaHistory = (): IdeaHistoryState => ({version:1,revision:0,resolutions:[],decisions:[],rosters:[],approvals:[],audit:[]})
export const normalizeHistoricalName = (value: unknown) => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase()
export const sourceText = (value: unknown) => String(value??'').trim()
export const availableSourceValue = (value: unknown) => !['','-','n/a','tbd','w/o'].includes(normalizeHistoricalName(value))
export const historicalTypeFromRows = (rows:HistoricalSource['rows']):{type:Idea['type'];pending:boolean} => {
  const values=[...new Set(rows.map(r=>sourceText(r.cells[12]).toUpperCase()))]
  if(values.length===1&&['PACKAGE','PARTS','PROCESS'].includes(values[0]))return {type:values[0]==='PACKAGE'?'Package':values[0]==='PARTS'?'Parts':'Process',pending:false}
  return {type:'Process',pending:true}
}
const canonicalMbi = (value: string) => /^MBI-(?:[1-9]|1[0-2])-\d{4}-(?!0000)\d{4}$/.test(value)
const sourceYear = (value: unknown): number|null => typeof value==='number'&&Number.isInteger(value)&&value>=2000&&value<=2100?value:null
const sourceSaving = (value: unknown): number|null => typeof value==='number'&&Number.isFinite(value)?value:null
function ensure(condition: unknown,message: string): asserts condition {if(!condition)throw new Error(message)}

export function reconcileHistoricalSource(source: HistoricalSource,snapshot: Pick<AppSnapshot,'profiles'|'ideas'>): ReconciliationPreview {
  const groups=new Map<string,ReconciliationPreview['groups'][number]>()
  const names=new Map<string,{originalName:string;rows:number[];groups:string[];squads:string[];years:(number|null)[]}>()
  for(const row of source.rows){
    const c=row.cells,mbi=sourceText(c[4]).toUpperCase(),key=canonicalMbi(mbi)?mbi:`row:${row.row}`
    const group=groups.get(key)??{key,mbiId:canonicalMbi(mbi)?mbi:undefined,rows:[],title:sourceText(c[8]),responsibleNames:[],sourceSquads:[],years:[],statuses:[],savings:[],issues:[]}
    group.rows.push(row.row)
    const owner=sourceText(c[7]),squad=sourceText(c[6]),year=sourceYear(c[16]),status=sourceText(c[13]).toUpperCase(),saving=sourceSaving(c[21])
    for(const [items,value] of [[group.responsibleNames,owner],[group.sourceSquads,squad],[group.statuses,status]] as const)if(!items.includes(value))items.push(value)
    if(!group.years.includes(year))group.years.push(year)
    if(!group.savings.includes(saving))group.savings.push(saving)
    if(!canonicalMbi(mbi))group.issues.push('MBI ausente ou inválido; preservar identidade pela linha.')
    if(!availableSourceValue(c[8]))group.issues.push('Título ausente.')
    if(!availableSourceValue(owner))group.issues.push('Responsável ausente.')
    else {const nameKey=normalizeHistoricalName(owner),entry=names.get(nameKey)??{originalName:owner,rows:[],groups:[],squads:[],years:[]};entry.rows.push(row.row);if(!entry.groups.includes(key))entry.groups.push(key);if(!entry.squads.includes(squad))entry.squads.push(squad);if(!entry.years.includes(year))entry.years.push(year);names.set(nameKey,entry)}
    if(!availableSourceValue(squad))group.issues.push('Squad ausente.')
    if(year===null)group.issues.push('Ano da última mudança de status ausente.')
    if(!historicalStatuses[status])group.issues.push('Status desconhecido.')
    if(saving===null)group.issues.push('Saving anual desconhecido.')
    if(saving!==null&&saving<0)group.issues.push('Saving negativo: revisar classificação e valor.')
    if(!availableSourceValue(c[10]))group.issues.push('Part Number ausente; pode ser aplicável a processo.')
    if(sourceText(c[8])!==group.title)group.issues.push('Títulos diferentes no mesmo MBI.')
    groups.set(key,group)
  }
  for(const g of groups.values()){
    if(g.rows.length>1)g.issues.push('MBI em várias linhas: homologar detalhes e total sem somar automaticamente.')
    if(g.statuses.length>1)g.issues.push('Status conflitantes.')
    if(g.savings.length>1)g.issues.push('Valores anuais diferentes.')
    if(g.sourceSquads.length>1)g.issues.push('Squads diferentes na fonte.')
    g.issues=[...new Set(g.issues)]
    g.importedIdeaId=snapshot.ideas.find(i=>i.historical?.sourceHash===source.hash&&i.historical.rows.some(r=>g.rows.includes(r)))?.id
    if(!g.importedIdeaId&&g.mbiId&&snapshot.ideas.some(i=>i.mbiId?.toUpperCase()===g.mbiId))g.issues.push('MBI já cadastrado: conciliação com dado existente necessária.')
  }
  return {sourceHash:source.hash,rowCount:source.rows.length,groups:[...groups.values()],names:[...names.values()].map(entry=>{
    const {originalName}=entry
    const tokens=normalizeHistoricalName(originalName).split(' ').filter(t=>t.length>2)
    return {...entry,candidates:snapshot.profiles.filter(p=>{
      const name=normalizeHistoricalName(p.name)
      return name===normalizeHistoricalName(originalName)||tokens.length>=2&&tokens.every(t=>name.split(' ').includes(t))
    }).map(p=>({id:p.id,name:p.name,squadId:p.squadId,exact:normalizeHistoricalName(p.name)===normalizeHistoricalName(originalName)}))}
  }).sort((a,b)=>{const rank=(n:typeof a)=>n.candidates.length===1?(n.candidates[0].exact?0:1):2;return rank(a)-rank(b)||a.originalName.localeCompare(b.originalName)})}
}

/** Imports the source as a provisional catalog without inventing identity, origin or credits. */
export function buildPendingHistoricalIdeas(source:HistoricalSource,snapshot:AppSnapshot,actor:string,now:string,newId:()=>string):Idea[] {
  const preview=reconcileHistoricalSource(source,snapshot)
  const rowsByNumber=new Map(source.rows.map(row=>[row.row,row]))
  return preview.groups.filter(g=>!g.importedIdeaId).map(group=>{
    const rows=group.rows.map(n=>rowsByNumber.get(n)!).filter(Boolean),first=rows[0].cells
    const classification=historicalTypeFromRows(rows)
    const names=group.responsibleNames.filter(availableSourceValue)
    const statuses=group.statuses.filter(s=>Boolean(historicalStatuses[s]))
    const statusCode=group.statuses.length===1&&statuses.length===1?statuses[0]:'LI1'
    const sourceSquad=group.sourceSquads.length===1?normalizeHistoricalName(group.sourceSquads[0]).match(/^squad\s*0?([1-8])$/)?.[1]:undefined
    const squadId=sourceSquad&&snapshot.squads.some(s=>s.id===`squad-${sourceSquad}`)?`squad-${sourceSquad}`:'squad-pending'
    const saving=rows.length===1&&group.savings.length===1&&group.savings[0]!==null&&group.savings[0]>=0?group.savings[0]:null
    const pending=['originYear','originSquad','responsibility']
    if(!availableSourceValue(group.title))pending.push('title')
    if(classification.pending)pending.push('type')
    if(names.length!==1)pending.push('authorship')
    if(statusCode==='LI1'&&!(group.statuses.length===1&&statuses.length===1))pending.push('status')
    if(squadId==='squad-pending')pending.push('squad')
    if(saving===null)pending.push('saving')
    if(rows.length>1)pending.push('multiPnSaving')
    if(['LI4','LI5'].includes(statusCode))pending.push('approvalDate','approvedSaving')
    const owner=names[0]??'Responsável pendente'
    const partNumbers=[...new Set(rows.flatMap(r=>availableSourceValue(r.cells[10])?sourceText(r.cells[10]).split(/[\r\n|;,]+/).map(s=>s.trim()).filter(Boolean):[]))]
    const year=group.years.length===1?group.years[0]:null
    return {id:newId(),mbiId:group.mbiId,title:availableSourceValue(group.title)?group.title:`Título pendente · linha ${group.rows[0]}`,description:availableSourceValue(first[9])?sourceText(first[9]):'',category:sourceText(first[12]),type:classification.type,status:historicalStatuses[statusCode],squadId,department:sourceText(first[0]),owner,creator:owner,expectedSavingKnown:saving!==null,expectedSaving:saving??0,approvedSaving:0,forecastSaving:0,actualSaving:0,createdAt:'',plannedImplementation:'',priority:'Média',risk:'Médio',validation:'',tags:[],comments:0,attachments:0,history:[],partNumbers,historical:{sourceHash:source.hash,sheet:source.sheet,rows:group.rows,originalResponsible:names.join(' | '),originalSquads:group.sourceSquads,lastStatusUpdateYear:year,originYear:null,annualSaving:saving,importedAt:now,decisionReason:'Importação provisória autorizada; pendências serão homologadas depois.',pendingFields:[...new Set(pending)],originalStatuses:group.statuses}} satisfies Idea
  })
}

/** Produces a new idea only after an explicit group decision; never mutates the snapshot. */
export function buildHistoricalIdea(source: HistoricalSource,decision: HistoricalDecision,resolutions: PersonResolution[],snapshot: AppSnapshot,actor: string,now: string,id: string): Idea {
  const group=reconcileHistoricalSource(source,snapshot).groups.find(g=>g.key===decision.key)
  ensure(group,'Grupo de origem não encontrado.')
  ensure(group.rows.length===decision.rows.length&&new Set(decision.rows).size===group.rows.length&&group.rows.every(r=>decision.rows.includes(r)),'A decisão deve incluir exatamente todas as linhas do grupo.')
  ensure(!group.importedIdeaId,'Grupo já importado; não sobrescrever alterações manuais.')
  ensure(!group.mbiId||!snapshot.ideas.some(i=>i.mbiId?.toUpperCase()===group.mbiId),'MBI já cadastrado; resolva a conciliação antes da carga.')
  ensure(decision.title.trim()&&decision.reason.trim(),'Informe título e justificativa da homologação.')
  ensure(snapshot.squads.some(s=>s.id===decision.squadId),'Selecione um squad operacional válido.')
  ensure(!decision.originSquadId||snapshot.squads.some(s=>s.id===decision.originSquadId),'Squad de origem inválido.')
  ensure(historicalStatuses[decision.status],'Status de origem inválido.')
  ensure(decision.annualSaving===null||Number.isFinite(decision.annualSaving)&&decision.annualSaving>=0,'Saving anual inválido.')
  if(group.rows.length>1){
    ensure(decision.savingMethod,'MBI em várias linhas: classifique o saving antes de importar.')
    const values=source.rows.filter(r=>decision.rows.includes(r.row)).map(r=>sourceSaving(r.cells[21]))
    if(decision.savingMethod==='repeated_total')ensure(values.every(v=>v!==null&&v===values[0])&&decision.annualSaving===values[0],'Total repetido divergente das linhas.')
    if(decision.savingMethod==='per_pn_sum')ensure(values.every(v=>v!==null)&&decision.annualSaving!==null&&Math.round(decision.annualSaving*100)===values.reduce<number>((sum,v)=>sum+Math.round((v??0)*100),0),'Soma por PN divergente das linhas.')
  }
  const matching=resolutions.filter(r=>normalizeHistoricalName(r.originalName)===normalizeHistoricalName(decision.responsibleName))
  const scoped=matching.filter(r=>r.rows?.some(row=>decision.rows.includes(row)))
  ensure(!scoped.length||scoped.every(r=>decision.rows.every(row=>r.rows?.includes(row))),'Grupo contém linhas com vínculos pessoais diferentes; revise a divisão do MBI.')
  const resolution=scoped[0]??matching.find(r=>!r.rows?.length)
  const profile=snapshot.profiles.find(p=>p.id===resolution?.profileId)
  // Historical authorship remains available while current responsibility is reviewed.
  const ongoing=['LI1','LI2','LI3'].includes(decision.status)
  // Historical ongoing ideas can retain pending responsibility until a successor is confirmed.
  ensure(availableSourceValue(decision.responsibleName),'Informe o responsável histórico; não invente autoria.')
  ensure(group.responsibleNames.includes(decision.responsibleName)||decision.reason.trim().length>=10,'Justifique a correção do responsável histórico.')
  const rows=source.rows.filter(r=>decision.rows.includes(r.row)),first=rows[0].cells
  const partNumbers=[...new Set(rows.flatMap(r=>availableSourceValue(r.cells[10])?sourceText(r.cells[10]).split(/[\r\n|;,]+/).map(s=>s.trim()).filter(Boolean):[]))]
  const years=group.years.filter((y):y is number=>y!==null)
  const historical={sourceHash:source.hash,sheet:source.sheet,rows:decision.rows,originalResponsible:decision.responsibleName,originalSquads:group.sourceSquads,lastStatusUpdateYear:group.years.length===1?years[0]??null:null,originYear:decision.originYear,originSquadId:decision.originSquadId,ownerProfileId:profile?.id,originalProfileId:resolution?.successor?resolution.originalPersonId:profile?.id,successor:resolution?.successor&&resolution.profileId?{profileId:resolution.profileId,reason:resolution.reason,actor,at:now}:undefined,annualSaving:decision.annualSaving,approvedAt:decision.approvedAt,importedAt:now,decisionReason:decision.reason+(ongoing&&!profile?' | Responsável atual pendente de definição.':'' )+(ongoing&&!decision.originYear?' | Origem pendente de comprovação.':'' )}
  return {id,mbiId:group.mbiId,title:decision.title.trim(),description:availableSourceValue(first[9])?sourceText(first[9]):'',category:sourceText(first[12]),type:decision.type,status:historicalStatuses[decision.status],squadId:decision.squadId,department:sourceText(first[0]),owner:profile?.name??decision.responsibleName,creator:decision.responsibleName,expectedSavingKnown:decision.annualSaving!==null,expectedSaving:decision.annualSaving??0,approvedSaving:['LI4','LI5'].includes(decision.status)?decision.annualSaving??0:0,forecastSaving:0,actualSaving:0,createdAt:'',plannedImplementation:'',priority:'Média',risk:'Médio',validation:'',tags:[],comments:0,attachments:0,history:[],historical,partNumbers}
}

export function validateRoster(roster: YearRoster,profiles: Profile[],squads: {id:string}[]) {
  ensure(roster.year>=2026&&roster.year<=2100,'Exercício inválido.')
  ensure(validDate(roster.referenceDate)&&Number(roster.referenceDate.slice(0,4))===roster.year,'Data de referência deve pertencer ao exercício.')
  ensure(roster.reason.trim(),'Informe a justificativa da composição.')
  ensure(roster.memberships.length>0,'Informe os integrantes da composição.')
  ensure(new Set(roster.memberships.map(m=>m.personId)).size===roster.memberships.length,'Pessoa em mais de um squad na composição.')
  const names=roster.memberships.map(m=>normalizeHistoricalName(profiles.find(p=>p.id===m.personId)?.name??m.name))
  ensure(new Set(names).size===names.length,'Pessoa repetida por nome na composição; concilie o registro histórico com o cadastro.')
  for(const m of roster.memberships){ensure(profiles.some(p=>p.id===m.personId)||m.personId.startsWith('historical:')&&Boolean(m.name?.trim()),'Pessoa histórica precisa de nome, sem criar login.');ensure(squads.some(s=>s.id===m.squadId),'Squad não cadastrado.')}
  ensure(new Set(roster.targets.map(t=>t.squadId)).size===roster.targets.length,'Metas duplicadas.')
  for(const t of roster.targets)ensure(squads.some(s=>s.id===t.squadId)&&Number.isFinite(t.value)&&t.value>=0,'Meta inválida.')
}
export function validDate(date: string) {return /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date}

export function calculateAnnualApproval(input: {idea: Idea; approvedAt: string; amount: number; originSquadId: string; state: IdeaHistoryState; profiles: Profile[]; actor: string; now: string; id: string}): AnnualApproval {
  const {idea,state}=input
  ensure(validDate(input.approvedAt),'Informe data efetiva válida da aprovação.')
  ensure(input.approvedAt<=input.now.slice(0,10),'A aprovação não pode ter data futura.')
  ensure(input.approvedAt.startsWith('2027-'),'Regra homologada somente para a transição 2026–2027.')
  ensure(['Registrada (LI2)','Com Saving Estimado (LI3)'].includes(idea.status),'Somente ongoing LI2/LI3; LI1 depende de homologação.')
  ensure(!state.approvals.some(a=>a.ideaId===idea.id),'Ideia já possui crédito aprovado. Revisão exige estorno homologado.')
  ensure(Number.isFinite(input.amount)&&input.amount>=0&&Number.isSafeInteger(Math.round(input.amount*100)),'Saving aprovado inválido.')
  const origin=state.rosters.find(r=>r.year===2026),destination=state.rosters.find(r=>r.year===2027)
  ensure(origin&&destination,'Homologue as composições de 2026 e 2027 antes de aprovar.')
  ensure(destination.referenceDate<=input.approvedAt,'Composição de destino posterior à aprovação.')
  ensure((idea.historical?.originYear??idea.origin?.year)===2026,'Homologue a origem em 2026 antes de aplicar a transição.')
  ensure((idea.historical?.originSquadId??idea.origin?.squadId)===input.originSquadId,'Squad de origem deve corresponder à homologação da ideia.')
  const members=origin.memberships.filter(m=>m.squadId===input.originSquadId)
  ensure(members.length,'Squad de origem sem composição homologada.')
  const representations=members.map(m=>{
    const person=input.profiles.find(p=>p.id===m.personId)??(m.name?{id:m.personId,name:m.name}:undefined)
    ensure(person,'Integrante histórico não cadastrado.')
    const successors=state.resolutions.filter(r=>r.successor&&(r.originalPersonId===person.id||!r.originalPersonId&&normalizeHistoricalName(r.originalName)===normalizeHistoricalName(person.name)))
    ensure(new Set(successors.map(r=>r.profileId)).size<=1,'Sucessores conflitantes.')
    const representedBy=successors[0]?.profileId??person.id
    const representative=input.profiles.find(p=>p.id===representedBy)
    ensure(representative?.active&&representative.role==='SQUAD_MEMBER',`Defina sucessor ativo para ${person.name}.`)
    const membership=destination.memberships.find(m=>m.personId===representedBy)
    ensure(membership,`Destino de ${representative.name} não homologado.`)
    return {originalId:person.id,representedBy,squadId:membership.squadId}
  })
  const destinations=[...new Set(representations.map(r=>r.squadId))].sort(),cents=Math.round(input.amount*100),base=Math.floor(cents/destinations.length),residual=cents%destinations.length
  ensure(destinations.every(squadId=>destination.targets.some(t=>t.squadId===squadId)),'Configure a meta de cada squad de destino.')
  return {id:input.id,ideaId:idea.id,approvedAt:input.approvedAt,recordedAt:input.now,year:2027,amount:cents/100,rule:'squad-origin-2026-2027',originYear:2026,originSquadId:input.originSquadId,originRosterVersion:origin.version,destinationRosterVersion:destination.version,representations,shares:destinations.map((squadId,i)=>({squadId,numerator:1,denominator:destinations.length,amount:(base+(i<residual?1:0))/100})),actor:input.actor}
}

export function annualCreditSummary(state: IdeaHistoryState,year: number) {
  const approvals=state.approvals.filter(a=>a.year===year),roster=state.rosters.find(r=>r.year===year)
  return {year,total:approvals.reduce((s,a)=>s+Math.round(a.amount*100),0)/100,ideas:approvals.length,squads:(roster?.targets??[]).map(t=>({...t,approved:approvals.reduce((sum,a)=>sum+Math.round((a.shares.find(s=>s.squadId===t.squadId)?.amount??0)*100),0)/100}))}
}

/** Rebuild portfolio counters after historical imports, without persisting derived totals. */
export function projectHistoricalSquads(snapshot:AppSnapshot) {
  if(!snapshot.ideas.some(i=>i.historical||i.annualApproval))return snapshot.squads
  return snapshot.squads.map(squad=>{
    const ideas=snapshot.ideas.filter(i=>i.squadId===squad.id||i.annualApproval?.shares.some(s=>s.squadId===squad.id))
    const saving=ideas.filter(i=>['Aprovadas (LI4)','Implementadas (LI5)'].includes(i.status)).reduce((sum,i)=>sum+Math.round((i.annualApproval?i.annualApproval.shares.find(s=>s.squadId===squad.id)?.amount??0:i.approvedSaving)*100),0)/100
    return {...squad,ideasCount:ideas.length,approvedCount:ideas.filter(i=>i.status==='Aprovadas (LI4)').length,implementedCount:ideas.filter(i=>i.status==='Implementadas (LI5)').length,saving,performance:squad.target?Math.round(saving/squad.target*100):0}
  })
}
