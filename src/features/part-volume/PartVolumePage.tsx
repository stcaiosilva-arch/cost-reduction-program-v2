import { useState } from 'react'
import { usePermissions } from '../../hooks/usePermissions'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Field,Input,Select } from '../../components/forms/Fields'
import { Button } from '../../components/ui/Button'
import { LoadingState } from '../../components/feedback/States'
import { usePartVolume } from './usePartVolume'
import { PartVolumeResult } from './PartVolumeResult'
import { PartVolumeImport } from './PartVolumeImport'
import { PartVolumeRules } from './PartVolumeRules'
import './part-volume.css'

export default function PartVolumePage() {
  const {can}=usePermissions(),workspace=usePartVolume()
  const [query,setQuery]=useState(''),[selectedYear,setYear]=useState<number|null>(null)
  const year=selectedYear??workspace.catalog.years[0]??2026
  if(!can('partVolume.view'))return <Card><p role="alert">Seu perfil não tem acesso ao Part Volume Calculator.</p></Card>
  return <div className="part-volume"><PageHeader eyebrow="Production Control · Ferramentas" title="Annual Part Volume Calculator" description="Estimate annual part demand based on PPL applicability and Business Plan volume."/>
    <Card><form className="pv-search" onSubmit={e=>{e.preventDefault();void workspace.search(query,year)}}><Field label="Part Number / P/NO"><Input value={query} placeholder="28270 07BE0" onChange={e=>{setQuery(e.target.value);workspace.invalidate()}}/></Field><Field label="Ano do BP"><Select value={year} onChange={e=>{setYear(Number(e.target.value));workspace.invalidate()}}>{(workspace.catalog.years.length?workspace.catalog.years:[2026]).map(y=><option key={y}>{y}</option>)}</Select></Field><Button type="submit" disabled={workspace.loading||!query.trim()}>Search</Button></form></Card>
    {workspace.error&&<Card><p role="alert">{workspace.error}</p><Button variant="secondary" onClick={()=>void workspace.reload()}>Tentar carregar fontes novamente</Button></Card>}
    {workspace.loading&&<LoadingState label="Consultando PPL e Business Plan…"/>}
    {!workspace.searched&&!workspace.error&&<Card><p>Informe um Part Number para consultar a demanda anual. Espaços são normalizados apenas para busca; o PN original é preservado.</p></Card>}
    {workspace.searched&&!workspace.loading&&!workspace.error&&!workspace.result&&<Card>{workspace.suggestions.length?<><p>Selecione um PN da lista. Sugestões não são calculadas automaticamente.</p><ul>{workspace.suggestions.map(p=><li key={p.id}><Button variant="ghost" onClick={()=>void workspace.search(p.partNumber,year,p.id)}>{p.partNumber} · {p.partName}</Button></li>)}</ul></>:<p>Nenhum Part Number encontrado na PPL atual.</p>}</Card>}
    {workspace.result&&<PartVolumeResult result={workspace.result}/>}
    {can('partVolume.manageData')&&<Card><PartVolumeImport reload={workspace.reload} onChange={workspace.invalidate} imports={workspace.catalog.imports}/></Card>}
    {can('partVolume.manageRules')&&<Card><PartVolumeRules rules={workspace.catalog.rules} reload={workspace.reload} onChange={workspace.invalidate}/></Card>}
  </div>
}
