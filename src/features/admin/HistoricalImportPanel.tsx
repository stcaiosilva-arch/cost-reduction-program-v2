import { useEffect, useState } from 'react'
import { useAppData } from '../../app/providers/DataProvider'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { Field, Input, Select, Textarea } from '../../components/forms/Fields'
import { encodeFile, lanRpc } from '../../services/lanTransport'
import { annualCreditSummary, historicalStatuses, normalizeHistoricalName } from '../../lib/import/historical'
import { formatBRL } from '../../lib/utils/formatters'
import type { AnnualApproval, HistoricalDecision, IdeaHistoryState, ReconciliationPreview, YearRoster } from '../../types/ideaHistory'

type Loaded = {state: IdeaHistoryState; preview: ReconciliationPreview|null}
const sections = [['cleanup','Limpeza do banco'],['source','Planilha'],['people','Pessoas e sucessores'],['ideas','Conciliação de ideias'],['roster','Composições anuais'],['approval','Aprovação e crédito anual']] as const
type Section = typeof sections[number][0]

export function HistoricalImportPanel(){
  const {data,reload}=useAppData()
  const [loaded,setLoaded]=useState<Loaded|null>(null),[section,setSection]=useState<Section>('source')
  const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const [search,setSearch]=useState(''),[personName,setPersonName]=useState(''),[profileId,setProfileId]=useState(''),[successor,setSuccessor]=useState(false),[personReason,setPersonReason]=useState('')
  const [originalPersonId,setOriginalPersonId]=useState('')
  const [personRows,setPersonRows]=useState('')
  const [cleanup,setCleanup]=useState<{file:string;revision:number;hash:string;counts:Record<string,number>;preservedAccounts:{id:string;name:string;role:string;active:boolean;username?:string}[];provisionalSquadLinks:number}|null>(null)
  const [decision,setDecision]=useState<HistoricalDecision|null>(null)
  const [year,setYear]=useState(2026),[referenceDate,setReferenceDate]=useState('2026-12-31'),[rosterReason,setRosterReason]=useState('')
  const [memberships,setMemberships]=useState<YearRoster['memberships']>([]),[targets,setTargets]=useState<Record<string,string>>({}),[historicalName,setHistoricalName]=useState(''),[historicalSquad,setHistoricalSquad]=useState('')
  const [ideaId,setIdeaId]=useState(''),[approvalDate,setApprovalDate]=useState(''),[amount,setAmount]=useState(''),[summaryYear,setSummaryYear]=useState(2027)
  const [approvalPreview,setApprovalPreview]=useState<{approval:AnnualApproval;request:{expectedRevision:number;ideaId:string;approvedAt:string;amount:number;originSquadId:string}}|null>(null)
  const load=async()=>{setLoaded(await lanRpc<Loaded>('history.load'))}
  useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:'Falha ao carregar preparação.'))},[])
  const action=async(work:()=>Promise<unknown>,success:string)=>{
    if(busy)return
    setBusy(true);setError('');setMessage('')
    try{await work();await load();await reload();setMessage(success)}catch(e){setError(e instanceof Error?e.message:'Operação não concluída.')}finally{setBusy(false)}
  }
  if(!data)return null
  const activeProfiles=data.profiles.filter(p=>p.active&&p.role==='SQUAD_MEMBER')
  const state=loaded?.state,preview=loaded?.preview
  const group=preview?.groups.find(g=>g.key===decision?.key)
  const rows=state?.source?.rows.filter(r=>group?.rows.includes(r.row))??[]
  const roster=state?.rosters.find(r=>r.year===year)
  const summary=state?annualCreditSummary(state,summaryYear):null
  const selectedIdea=data.ideas.find(i=>i.id===ideaId)
  const squadOptions=<><option value="">Selecione</option>{data.squads.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</>
  const nameOf=(id:string)=>data.profiles.find(p=>p.id===id)?.name??id
  function selectGroup(key:string){
    const g=preview?.groups.find(g=>g.key===key);if(!g)return
    const first=state?.source?.rows.find(r=>r.row===g.rows[0])?.cells
    const type=String(first?.[12]??'').toUpperCase()
    setDecision({key:g.key,rows:g.rows,title:g.title,status:g.statuses.length===1?g.statuses[0]:'',type:type==='PACKAGE'?'Package':type==='PARTS'?'Parts':'Process',squadId:'',originSquadId:'',originYear:null,annualSaving:g.savings.length===1?g.savings[0]:null,responsibleName:g.responsibleNames.length===1?g.responsibleNames[0]:'',reason:''})
  }
  function chooseYear(value:number){setYear(value);setReferenceDate(`${value}-01-01`);setMemberships([]);setTargets({});setRosterReason('')}
  return <div className="space-y-4">
    <Card><CardHeader title="Histórico e virada anual" subtitle="Prepare a fonte, homologue pessoas e ideias e preserve as composições de cada exercício."/>
      <nav className="flex flex-wrap gap-2" aria-label="Etapas da importação histórica">{sections.map(([key,label])=><Button key={key} variant={section===key?'primary':'secondary'} disabled={busy} onClick={()=>{setSection(key);setSearch('')}}>{label}</Button>)}</nav>
      {error&&<p className="mt-3 text-red-700" role="alert">{error}</p>}{message&&<p className="mt-3 text-emerald-700" role="status">{message}</p>}
      {!loaded&&<p className="mt-3">Carregando preparação…</p>}
    </Card>
    {section==='cleanup'&&<Card><CardHeader title="Prévia da limpeza operacional" subtitle="Preserva contas, credenciais, roles e vínculos de acesso. Remove ideias fictícias e dados operacionais dependentes."/>
      <Button disabled={busy} onClick={()=>void action(async()=>setCleanup(await lanRpc('cleanup.preview')),'Prévia atualizada.')}>Gerar prévia</Button>
      {cleanup&&<><p className="mt-3">Arquivo: {cleanup.file}</p><p>Revisão: {cleanup.revision} · Vínculos de squad dos perfis mantidos provisoriamente: {cleanup.provisionalSquadLinks}</p>
        <table className="w-full text-sm"><thead><tr><th>Tipo</th><th>Quantidade atual</th></tr></thead><tbody>{Object.entries(cleanup.counts).map(([key,value])=><tr key={key}><td>{key}</td><td>{value}</td></tr>)}</tbody></table>
        <h3 className="mt-3 font-bold">Contas preservadas ({cleanup.preservedAccounts.length})</h3><ul>{cleanup.preservedAccounts.map(p=><li key={p.id}>{p.name} · {p.username} · {p.role} · {p.active?'ativo':'inativo'}</li>)}</ul>
        <Button className="mt-3" disabled={busy} onClick={()=>void action(async()=>{await lanRpc('cleanup.apply',{revision:cleanup.revision,hash:cleanup.hash});setCleanup(null)},'Limpeza concluída; backup restaurável criado.')}>Executar limpeza com backup</Button></>}
    </Card>}
    {section==='source'&&<Card><CardHeader title="Fonte histórica" subtitle="Somente a aba COST SAVING IDEAS (ALL) será preparada. O envio não importa ideias para o catálogo."/>
      {state?.source?<><p>{state.source.fileName}</p><p>{preview?.rowCount} linhas · {preview?.groups.length} grupos · {preview?.names.length} nomes</p><p>{preview?.groups.filter(g=>g.importedIdeaId).length} ideias importadas · {preview?.groups.filter(g=>!g.importedIdeaId&&g.issues.length).length} grupos com pendências · {preview?.groups.filter(g=>!g.importedIdeaId&&!g.issues.length).length} grupos sem alertas, aguardando homologação.</p><p className="mt-2 text-sm">A fonte fica preservada. Year representa a última mudança de status; não comprova a origem da ideia.</p><Button className="mt-3" onClick={()=>setSection('people')}>Revisar pessoas e sucessores</Button>{preview?.groups.some(g=>!g.importedIdeaId)&&<Button className="mt-3 ml-2" disabled={busy} onClick={()=>void action(()=>lanRpc('history.importPendingBatch',{expectedRevision:state.revision}),'Lote importado com pendências explícitas e sem créditos anuais.')}>Importar grupos com pendências</Button>}</>:<Field label="Planilha de ideias (.xlsx)"><Input type="file" accept=".xlsx" disabled={busy||!loaded} onChange={e=>{const file=e.target.files?.[0];if(!file)return;void action(async()=>{if(file.size>12_000_000)throw new Error('Arquivo excede 12 MB.');const encoded=await encodeFile(file);await lanRpc('history.stage',{fileName:file.name,data:encoded.data,expectedRevision:state?.revision??0})},'Planilha preparada. Nenhuma ideia foi adicionada ao catálogo.');e.target.value=''}}/></Field>}
      <p className="mt-3 text-sm">A aprovação anual está habilitada apenas para a regra homologada de 2026 → 2027. A regra de 2027 → 2028 permanece para definição futura.</p>
    </Card>}
    {section==='people'&&<Card><CardHeader title="Vínculos e substituições" subtitle="Sugestões por nome precisam de confirmação. O sucessor também representa a pessoa no rateio."/>
      <Input aria-label="Buscar nome histórico" placeholder="Buscar nome na planilha" value={search} onChange={e=>setSearch(e.target.value)}/>
      <Button variant="secondary" disabled={busy||!loaded} onClick={()=>void action(async()=>{let revision=state?.revision??0;for(const name of preview?.names.filter(n=>n.candidates.length===1&&n.candidates[0].exact&&!state?.resolutions.some(r=>normalizeHistoricalName(r.originalName)===normalizeHistoricalName(n.originalName)))??[]){await lanRpc('history.resolvePerson',{expectedRevision:revision++,originalName:name.originalName,profileId:name.candidates[0].id,successor:false,reason:'Correspondência completa única confirmada em lote.'})}},'Correspondências completas únicas confirmadas.')}>Confirmar nomes completos únicos em lote</Button>
      <div className="mt-3 max-h-64 overflow-auto"><table className="w-full text-sm"><thead><tr><th>Nome na fonte</th><th>Ocorrências / linhas</th><th>MBIs / squads / anos</th><th>Candidatos e decisão</th><th>Revisar</th></tr></thead><tbody>{preview?.names.filter(n=>normalizeHistoricalName(n.originalName).includes(normalizeHistoricalName(search))).map(n=>{const resolution=state?.resolutions.find(r=>normalizeHistoricalName(r.originalName)===normalizeHistoricalName(n.originalName));return <tr key={n.originalName}><td>{n.originalName}</td><td>{n.rows.length} · {n.rows.join(', ')}</td><td>{n.groups.join(', ')} · {n.squads.join(', ')} · {n.years.join(', ')}</td><td>{n.candidates.map(c=>`${c.name}${c.exact?' (completo)':' (parcial)'}`).join('; ')||'Sem candidato'} · {resolution?resolution.profileId?nameOf(resolution.profileId):'Nome original preservado':'Pendente'}</td><td><Button variant="secondary" onClick={()=>{setOriginalPersonId(resolution?.originalPersonId??'');setPersonName(n.originalName);setProfileId(resolution?.profileId??(n.candidates.length===1?n.candidates[0].id:''));setPersonRows(resolution?.rows?.join(',')??'');setSuccessor(resolution?.successor??false);setPersonReason(resolution?.reason??'')}}>Revisar</Button></td></tr>})}</tbody></table></div>
      <form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void action(()=>lanRpc('history.resolvePerson',{expectedRevision:state?.revision,originalName:personName,...(successor&&originalPersonId?{originalPersonId}:{}),profileId,rows:personRows.trim()?personRows.split(',').map(Number):undefined,successor,reason:personReason}),'Vínculo homologado e auditado.')}}>
        <Field label="Nome original"><Input required value={personName} onChange={e=>setPersonName(e.target.value)}/></Field>
        {personName&&<p className="text-sm">Sugestões: {preview?.names.find(n=>n.originalName===personName)?.candidates.map(c=>c.name).join('; ')||'Sem correspondência segura. Selecione ou indique sucessor.'}</p>}
        <Field label="Linhas específicas (se homônimo; separadas por vírgula)"><Input value={personRows} onChange={e=>setPersonRows(e.target.value)} placeholder="Vazio = toda a grafia"/></Field>
        <Field label="Participante cadastrado"><Select value={profileId} onChange={e=>setProfileId(e.target.value)}><option value="">Sem conta; preservar nome original</option>{activeProfiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <label className="flex gap-2"><input type="checkbox" checked={successor} onChange={e=>setSuccessor(e.target.checked)}/>É substituto da pessoa original, inclusive no rateio</label>
        {successor&&<Field label="Pessoa original na composição (quando já cadastrada)"><Select value={originalPersonId} onChange={e=>setOriginalPersonId(e.target.value)}><option value="">Vincular pelo nome histórico exato</option>{data.profiles.filter(p=>p.role==='SQUAD_MEMBER').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}{state?.rosters.flatMap(r=>r.memberships).filter((m,i,all)=>m.personId.startsWith('historical:')&&all.findIndex(x=>x.personId===m.personId)===i).map(m=><option key={m.personId} value={m.personId}>{m.name}</option>)}</Select></Field>}
        <Field label="Justificativa"><Textarea required value={personReason} onChange={e=>setPersonReason(e.target.value)}/></Field>
        <Button type="submit" disabled={busy||!loaded}>Homologar vínculo</Button>
      </form>
    </Card>}
    {section==='ideas'&&<Card><CardHeader title="Conciliação por ideia" subtitle="Um MBI pode conter várias linhas e PNs. Confira o conjunto antes de definir o valor total."/>
      <Input aria-label="Buscar ideia histórica" placeholder="Buscar MBI ou título" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="mt-3 max-h-72 overflow-auto"><table className="w-full text-sm"><thead><tr><th>Grupo / título</th><th>Linhas</th><th>Pendências</th><th>Revisão</th></tr></thead><tbody>{preview?.groups.filter(g=>`${g.key} ${g.title}`.toLowerCase().includes(search.toLowerCase())).map(g=><tr key={g.key}><td>{g.key}<br/>{g.title||'Título ausente'}</td><td>{g.rows.join(', ')}</td><td>{g.issues.join(' ')||'Revisão necessária'}</td><td>{g.importedIdeaId?'Importado':<Button variant="secondary" onClick={()=>selectGroup(g.key)}>Revisar grupo</Button>}</td></tr>)}</tbody></table></div>
      {decision&&group&&!group.importedIdeaId&&<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void action(()=>lanRpc('history.commitGroup',{expectedRevision:state?.revision,decision}),'Grupo homologado e importado. Backup preservado.')}}>
        <h3 className="font-bold">Homologar {decision.key}</h3>
        <p className="text-sm">{group.issues.join(' ')}</p>
        <div className="max-h-52 overflow-auto text-sm"><table><thead><tr><th>Linha</th><th>Responsável</th><th>Squad</th><th>Status</th><th>Year</th><th>PN</th><th>R$/ano</th></tr></thead><tbody>{rows.map(r=><tr key={r.row}>{[r.row,r.cells[7],r.cells[6],r.cells[13],r.cells[16],r.cells[10],r.cells[21]].map((v,i)=><td className="p-2" key={i}>{v===null?'Não informado':String(v)}</td>)}</tr>)}</tbody></table></div>
        <Field label="Título homologado"><Input required value={decision.title} onChange={e=>setDecision({...decision,title:e.target.value})}/></Field>
        <div className="form-grid"><Field label="Status homologado"><Select required value={decision.status} onChange={e=>setDecision({...decision,status:e.target.value})}><option value="">Selecione</option>{Object.entries(historicalStatuses).map(([code,label])=><option value={code} key={code}>{label}</option>)}</Select></Field>
          <Field label="Tipo"><Select value={decision.type} onChange={e=>setDecision({...decision,type:e.target.value as HistoricalDecision['type']})}>{['Package','Parts','Process'].map(t=><option key={t}>{t}</option>)}</Select></Field>
          <Field label="Squad operacional"><Select required value={decision.squadId} onChange={e=>setDecision({...decision,squadId:e.target.value})}>{squadOptions}</Select></Field>
          <Field label="Squad de origem comprovado (opcional)"><Select value={decision.originSquadId??''} onChange={e=>setDecision({...decision,originSquadId:e.target.value||undefined})}>{squadOptions}</Select></Field>
          <Field label="Ano de origem comprovado (opcional)"><Input type="number" min="2000" max="2100" value={decision.originYear??''} onChange={e=>setDecision({...decision,originYear:e.target.value?Number(e.target.value):null})}/></Field>
          <Field label="Saving anual total (vazio = desconhecido)"><Input type="number" min="0" step="0.01" value={decision.annualSaving??''} onChange={e=>setDecision({...decision,annualSaving:e.target.value?Number(e.target.value):null})}/></Field>
          {group.rows.length>1&&<Field label="Tratamento do saving nas linhas"><Select required value={decision.savingMethod??''} onChange={e=>setDecision({...decision,savingMethod:e.target.value as HistoricalDecision['savingMethod']})}><option value="">Classifique antes da carga</option><option value="repeated_total">Mesmo total repetido por PN</option><option value="per_pn_sum">Contribuições distintas por PN; somar</option><option value="manual_total">Total homologado por outra evidência</option></Select></Field>}
        </div>
        <Field label="Responsável original"><Input required list="historical-responsibles" value={decision.responsibleName} onChange={e=>setDecision({...decision,responsibleName:e.target.value})}/><datalist id="historical-responsibles">{group.responsibleNames.map(n=><option key={n} value={n}/>)}</datalist></Field>
        <p className="text-sm">O responsável atual será obtido do vínculo homologado. Dados fechados podem conservar a pessoa histórica sem login. Year e ano do MBI não comprovam o ano de origem.</p>
        <Field label="Justificativa da conciliação e evidência da origem"><Textarea required value={decision.reason} onChange={e=>setDecision({...decision,reason:e.target.value})}/></Field>
        <Button type="submit" disabled={busy}>Homologar e importar este grupo</Button>
      </form>}
    </Card>}
    {section==='roster'&&<Card><CardHeader title="Composições por exercício" subtitle="Homologue a equipe completa, inclusive pessoas históricas sem conta. A composição fica preservada após a confirmação."/>
      <Field label="Exercício"><Select value={year} onChange={e=>chooseYear(Number(e.target.value))}><option>2026</option><option>2027</option></Select></Field>
      {roster?<><p className="mt-3">Composição homologada em {roster.referenceDate} por {roster.actor}.</p><ul>{roster.memberships.map(m=><li key={m.personId}>{m.name??nameOf(m.personId)} · {data.squads.find(s=>s.id===m.squadId)?.name}</li>)}</ul></>:<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void action(()=>lanRpc('history.saveRoster',{expectedRevision:state?.revision,year,referenceDate,reason:rosterReason,memberships,targets:data.squads.map(s=>({squadId:s.id,value:Number(targets[s.id]??0)}))}),'Composição e metas homologadas.')}}>
        <Field label="Data de referência da composição"><Input type="date" required value={referenceDate} onChange={e=>setReferenceDate(e.target.value)}/></Field>
        <p className="text-sm">Escolha o squad de cada participante neste exercício; vazio significa fora desta composição. O cadastro atual serve apenas como referência.</p>
        <div className="max-h-72 overflow-auto space-y-2">{data.profiles.filter(p=>p.role==='SQUAD_MEMBER').map(p=><Field key={p.id} label={p.name}><Select value={memberships.find(m=>m.personId===p.id)?.squadId??''} onChange={e=>setMemberships([...memberships.filter(m=>m.personId!==p.id),...(e.target.value?[{personId:p.id,squadId:e.target.value}]:[])])}>{squadOptions}</Select></Field>)}</div>
        <div className="form-grid"><Field label="Pessoa histórica sem conta"><Input value={historicalName} onChange={e=>setHistoricalName(e.target.value)}/></Field><Field label="Squad histórico"><Select value={historicalSquad} onChange={e=>setHistoricalSquad(e.target.value)}>{squadOptions}</Select></Field></div>
        <Button variant="secondary" type="button" disabled={!historicalName.trim()||!historicalSquad} onClick={()=>{const personId=`historical:${normalizeHistoricalName(historicalName)}`;setMemberships([...memberships.filter(m=>m.personId!==personId),{personId,name:historicalName.trim(),squadId:historicalSquad}]);setHistoricalName('')}}>Adicionar pessoa histórica</Button>
        <ul>{memberships.filter(m=>m.name).map(m=><li key={m.personId}>{m.name} · {data.squads.find(s=>s.id===m.squadId)?.name} <button type="button" onClick={()=>setMemberships(memberships.filter(x=>x.personId!==m.personId))}>Remover</button></li>)}</ul>
        <div className="form-grid">{data.squads.map(s=><Field key={s.id} label={`Meta anual · ${s.name}`}><Input type="number" min="0" step="0.01" required value={targets[s.id]??''} onChange={e=>setTargets({...targets,[s.id]:e.target.value})}/></Field>)}</div>
        <Field label="Justificativa e fonte da composição completa"><Textarea required value={rosterReason} onChange={e=>setRosterReason(e.target.value)}/></Field>
        <p>{memberships.length} integrantes selecionados. Confira antes de homologar; essa versão será usada no rateio.</p>
        <Button disabled={busy||!loaded} type="submit">Homologar composição e metas de {year}</Button>
      </form>}
    </Card>}
    {section==='approval'&&<Card><CardHeader title="Aprovação e crédito anual" subtitle="Ongoing de 2026 aprovado em 2027: divisão igual entre os squads de destino, considerando os sucessores."/>
      <form className="space-y-3" onChange={()=>setApprovalPreview(null)} onSubmit={e=>{e.preventDefault();void action(async()=>{const request={expectedRevision:state?.revision??0,ideaId,approvedAt:approvalDate,amount:Number(amount),originSquadId:selectedIdea?.historical?.originSquadId??selectedIdea?.origin?.squadId??''};const approval=await lanRpc<AnnualApproval>('history.previewApproval',request);setApprovalPreview({approval,request})},'Simulação pronta. Confira as parcelas antes de confirmar.')}}>
        <Field label="Ideia ongoing homologada"><Select required value={ideaId} onChange={e=>{setIdeaId(e.target.value);const i=data.ideas.find(i=>i.id===e.target.value);setAmount(i?.expectedSavingKnown===false?'':String(i?.expectedSaving??''))}}><option value="">Selecione</option>{data.ideas.filter(i=>(i.historical||i.origin)&&!i.annualApproval&&['Registrada (LI2)','Com Saving Estimado (LI3)'].includes(i.status)).map(i=><option value={i.id} key={i.id}>{i.mbiId??'Sem MBI'} · {i.title}</option>)}</Select></Field>
        <p className="text-sm">{selectedIdea?`Origem homologada: ${selectedIdea.historical?.originYear??selectedIdea.origin?.year??'pendente'} · ${data.squads.find(s=>s.id===(selectedIdea.historical?.originSquadId??selectedIdea.origin?.squadId))?.name??'squad pendente'}`:'Selecione uma ideia. LI1 permanece pendente de definição de elegibilidade.'}</p>
        <Field label="Data efetiva de aprovação"><Input required type="date" min="2027-01-01" max="2027-12-31" value={approvalDate} onChange={e=>setApprovalDate(e.target.value)}/></Field>
        <Field label="Saving aprovado total"><Input required type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></Field>
        <Button disabled={busy||!loaded} type="submit">Simular aprovação e rateio</Button>
      </form>
      {approvalPreview&&<div className="mt-4 rounded border p-3"><h3>Rateio proposto · {approvalPreview.approval.approvedAt}</h3><ul>{approvalPreview.approval.shares.map(s=><li key={s.squadId}>{data.squads.find(x=>x.id===s.squadId)?.name} · 1/{s.denominator} · {formatBRL(s.amount)}</li>)}</ul><p className="my-2">Total: {formatBRL(approvalPreview.approval.amount)}. A aprovação fica vinculada a 2027 e não será redistribuída pela virada do ano.</p><Button disabled={busy} onClick={()=>void action(async()=>{await lanRpc('history.approve',approvalPreview.request);setApprovalPreview(null)},'Aprovação registrada e rateio congelado.')}>Confirmar aprovação e rateio</Button></div>}
      <div className="mt-5"><Field label="Exercício da apuração"><Input type="number" min="2026" max="2100" value={summaryYear} onChange={e=>setSummaryYear(Number(e.target.value))}/></Field><p className="my-3">Crédito aprovado: <strong>{formatBRL(summary?.total??0)}</strong> · {summary?.ideas??0} ideias únicas</p><table className="w-full text-sm"><thead><tr><th>Squad</th><th>Meta</th><th>Aprovado no exercício</th></tr></thead><tbody>{summary?.squads.map(s=><tr key={s.squadId}><td>{data.squads.find(x=>x.id===s.squadId)?.name}</td><td>{formatBRL(s.value)}</td><td>{formatBRL(s.approved)}</td></tr>)}</tbody></table>
        <p className="mt-3 text-sm">Esta apuração contém os créditos da nova regra. O acervo histórico e o realizado financeiro/MCE permanecem separados. A virada não reaproveita aprovações do ano anterior.</p>
        <ul className="mt-3 space-y-2">{state?.approvals.filter(a=>a.year===summaryYear).map(a=><li key={a.id}>{data.ideas.find(i=>i.id===a.ideaId)?.title} · {a.approvedAt} · {a.shares.map(s=>`${data.squads.find(x=>x.id===s.squadId)?.name}: ${formatBRL(s.amount)} (1/${s.denominator})`).join(' · ')}</li>)}</ul>
      </div>
    </Card>}
  </div>
}
