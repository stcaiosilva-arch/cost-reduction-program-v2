import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../app/providers/AuthProvider'
import { studioService } from '../../services/studio.service'
import type { PackageRevision } from '../../types/studio'
import type { Profile } from '../../types/domain'
import { formatBRL } from '../../lib/utils/formatters'

export function PackageIdeaFiles({ideaId}:{ideaId:string}) {
  const {profile}=useAuth()
  const {id='package-local',name='Colaborador local',email='',role='ADMIN',department='Local',active=true}=profile??{}
  const actor=useMemo<Profile>(()=>({id,name,email,role,department,active}),[id,name,email,role,department,active])
  const [revisions,setRevisions]=useState<PackageRevision[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  useEffect(()=>{let live=true;void studioService.listPackageRevisions(ideaId,actor).then(rows=>{if(live)setRevisions(rows)}).catch(()=>{if(live)setError('Não foi possível carregar as revisões locais.')});return()=>{live=false}},[ideaId,actor])
  const download=async(id:string)=>{setBusy(true);setError('');try{const output=await studioService.generatePackageExport(id,actor),url=URL.createObjectURL(output.blob),a=document.createElement('a');a.href=url;a.download=output.record.fileName;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch(e){setError(e instanceof Error?e.message:'Não foi possível gerar o Excel.')}finally{setBusy(false)}}
  return <section className="id-card" aria-label="Arquivos Package Studio"><h2>Template e revisões de embalagem</h2><p className="id-subtitle">Baixe o Excel com os dados preservados de cada revisão, mesmo que ainda não tenha gerado o arquivo.</p>{error&&<p role="alert">{error}</p>}{revisions.map(r=><div key={r.id} className="id-mbi-record"><strong>{r.data.partNumber} · Revisão {r.revision}</strong><p>{new Date(r.createdAt).toLocaleString('pt-BR')} · {formatBRL(r.result.annualSaving)} / ano</p><button className="id-text-link" disabled={busy} onClick={()=>void download(r.id)}>Baixar Excel · revisão {r.revision}</button></div>)}{!revisions.length&&!error&&<p>Nenhuma revisão local disponível neste navegador.</p>}<Link className="id-text-link" to={`/package-studio?ideaId=${ideaId}`}>Abrir Package Studio</Link></section>
}
