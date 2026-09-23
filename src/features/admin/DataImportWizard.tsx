import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { AlertTriangle, CheckCircle2, Database, Download, FileSpreadsheet, RefreshCw, Trash2, Upload } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAppData } from '../../app/providers/DataProvider'
import { useAuth } from '../../app/providers/AuthProvider'
import { activeProviderName } from '../../repositories'
import { autoMapColumns, createImportTemplate, importDomainLabels, importDomains, importFields, normalizeImport, readImportFile, sha256, suggestDomain } from '../../lib/import/workbook'
import { hasPermission } from '../../lib/permissions'
import type { ImportDomain, ImportIssue, ImportJob, ImportPreview, ImportSheet, ImportSheetMapping, ProgramImportPayload, ResetPreview } from '../../types/domain'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { Input, Select } from '../../components/forms/Fields'
import { Badge } from '../../components/ui/Badge'
import { formatDate } from '../../lib/utils/formatters'

const MAPPING_KEY = 'crp-import-column-mappings-v1'

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url)
}

function savedMappings(): Record<string, Record<string, string>> {
  try { return JSON.parse(localStorage.getItem(MAPPING_KEY) ?? '{}') as Record<string, Record<string, string>> } catch { return {} }
}

function displayCell(value: unknown) {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

export function DataImportWizard() {
  const { profile } = useAuth()
  const { previewImport, commitImport, listImportHistory, getResetPreview, resetTestData } = useAppData()
  const [file,setFile]=useState<File|null>(null),[sheets,setSheets]=useState<ImportSheet[]>([]),[mappings,setMappings]=useState<ImportSheetMapping[]>([])
  const [issues,setIssues]=useState<ImportIssue[]>([]),[preview,setPreview]=useState<ImportPreview|null>(null),[payload,setPayload]=useState<ProgramImportPayload|null>(null)
  const [history,setHistory]=useState<ImportJob[]>([]),[resetPreview,setResetPreview]=useState<ResetPreview|null>(null),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false)
  const canImport=Boolean(profile&&hasPermission(profile.role,'canImportData')),canReset=Boolean(profile&&hasPermission(profile.role,'canResetTestData'))
  const isSupabase=activeProviderName==='supabase'

  const refreshAdminData=async()=>{
    if(!isSupabase||!canImport)return
    setHistory(await listImportHistory().catch(()=>[]))
    if(canReset)setResetPreview(await getResetPreview().catch(()=>null))
  }
  useEffect(()=>{void refreshAdminData()},[isSupabase,canImport,canReset]) // eslint-disable-line react-hooks/exhaustive-deps

  const totals=useMemo(()=>mappings.reduce((sum,mapping)=>sum+(mapping.domain?sheets.find((sheet)=>sheet.name===mapping.sheetName)?.rows.length??0:0),0),[mappings,sheets])

  const onFile=async(event:ChangeEvent<HTMLInputElement>)=>{
    const selected=event.target.files?.[0];if(!selected)return
    setBusy(true);setPreview(null);setPayload(null);setIssues([])
    try{
      const parsed=await readImportFile(selected),stored=savedMappings()
      const next=parsed.map((sheet)=>{const domain=suggestDomain(sheet.name);return{sheetName:sheet.name,domain,columns:domain?(stored[`${domain}:${sheet.headers.join('|')}`]??autoMapColumns(sheet.headers,domain)): {}}})
      setFile(selected);setSheets(parsed);setMappings(next)
      toast.success(`${parsed.length} aba(s) e ${parsed.reduce((sum,sheet)=>sum+sheet.rows.length,0)} linha(s) lidas.`)
    }catch(reason){toast.error(reason instanceof Error?reason.message:'Falha ao ler arquivo.');setFile(null);setSheets([]);setMappings([])}finally{setBusy(false);event.target.value=''}
  }

  const changeDomain=(sheetName:string,domain:ImportDomain|'')=>setMappings((current)=>current.map((mapping)=>mapping.sheetName===sheetName?{...mapping,domain,columns:domain?autoMapColumns(sheets.find((sheet)=>sheet.name===sheetName)?.headers??[],domain):{}}:mapping))
  const changeColumn=(sheetName:string,key:string,source:string)=>setMappings((current)=>current.map((mapping)=>mapping.sheetName===sheetName?{...mapping,columns:{...mapping.columns,[key]:source}}:mapping))

  const validate=async()=>{
    if(!file)return
    const normalized=normalizeImport(sheets,mappings),errors=normalized.issues.filter((issue)=>issue.severity==='error')
    setIssues(normalized.issues);setPayload(normalized.payload);setPreview(null)
    if(errors.length){toast.error(`Corrija ${errors.length} erro(s) antes de continuar.`);return}
    setBusy(true)
    try{
      const result=await previewImport(normalized.payload)
      const storage=savedMappings();mappings.filter((mapping)=>mapping.domain).forEach((mapping)=>{const sheet=sheets.find((item)=>item.name===mapping.sheetName);if(sheet&&mapping.domain)storage[`${mapping.domain}:${sheet.headers.join('|')}`]=mapping.columns});localStorage.setItem(MAPPING_KEY,JSON.stringify(storage))
      setPreview({...result,issues:normalized.issues})
    }catch(reason){toast.error(reason instanceof Error?reason.message:'Falha ao validar no Supabase.')}finally{setBusy(false)}
  }

  const confirmImport=async()=>{
    if(!file||!payload||!preview)return
    setBusy(true)
    try{const warningCount=issues.filter((issue)=>issue.severity==='warning').length;await commitImport({fileName:file.name,fileHash:await sha256(file),payload,warningsAccepted:warningCount>0,warningCount});setFile(null);setSheets([]);setMappings([]);setIssues([]);setPreview(null);setPayload(null);await refreshAdminData()}catch(reason){toast.error(reason instanceof Error?reason.message:'Falha na importação.')}finally{setBusy(false)}
  }

  const runReset=async()=>{
    if(confirmation!=='LIMPAR DADOS DE TESTE')return
    setBusy(true)
    try{const result=await resetTestData(confirmation);setConfirmation('');setPreview(null);setPayload(null);toast.success(`${Object.values(result.deleted).reduce((sum,value)=>sum+Number(value),0)} registros removidos.`);await refreshAdminData()}catch(reason){toast.error(reason instanceof Error?reason.message:'Falha ao limpar dados.')}finally{setBusy(false)}
  }

  if(!isSupabase)return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] text-amber-800"><strong>Wizard disponível no provider Supabase.</strong><p className="mt-1">Configure <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> e <code>VITE_DATA_PROVIDER=supabase</code> no ambiente de deploy.</p></div>
  if(!canImport)return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-[11px] text-red-700">Seu perfil não possui permissão para importar dados.</div>

  return <div className="space-y-5">
    <Card>
      <CardHeader title="1. Arquivo e modelo" subtitle="Use o modelo oficial ou selecione uma planilha XLSX/CSV de até 5.000 linhas."/>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={async()=>downloadBlob(await createImportTemplate(),'modelo-importacao-cost-reduction.xlsx')}><Download size={15}/>Baixar modelo XLSX</Button>
        <label className="btn btn-primary btn-md cursor-pointer"><Upload size={15}/>Selecionar arquivo<input className="hidden" type="file" accept=".xlsx,.csv" onChange={onFile} disabled={busy}/></label>
      </div>
      {file&&<div className="mt-4 flex items-center gap-3 rounded-xl border border-sky-100 bg-sky-50 p-3"><FileSpreadsheet size={20} className="text-sky-700"/><div><strong className="block text-xs text-slate-700">{file.name}</strong><small className="text-[10px] text-slate-500">{sheets.length} aba(s) · {sheets.reduce((sum,sheet)=>sum+sheet.rows.length,0)} linhas encontradas</small></div></div>}
    </Card>

    {sheets.length>0&&<Card><CardHeader title="2. Mapear abas e colunas" subtitle="O app preenche correspondências conhecidas; ajuste as colunas da sua planilha quando necessário."/>
      <div className="space-y-4">{mappings.map((mapping)=>{const sheet=sheets.find((item)=>item.name===mapping.sheetName)!;return <div key={mapping.sheetName} className="rounded-xl border border-slate-200 p-4">
        <div className="mb-3 flex items-center justify-between gap-3"><div><strong className="text-xs text-slate-700">{mapping.sheetName}</strong><small className="ml-2 text-[10px] text-slate-400">{sheet.rows.length} linhas</small></div><Select value={mapping.domain} onChange={(event)=>changeDomain(mapping.sheetName,event.target.value as ImportDomain|'')}><option value="">Ignorar esta aba</option>{importDomains.map((domain)=><option value={domain} key={domain}>{importDomainLabels[domain]}</option>)}</Select></div>
        {mapping.domain&&<><div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{importFields[mapping.domain].map((field)=><label key={field.key} className="text-[9px] font-semibold text-slate-600"><span className="mb-1 block">{field.label}{field.required?' *':''}</span><Select value={mapping.columns[field.key]??''} onChange={(event)=>changeColumn(mapping.sheetName,field.key,event.target.value)}><option value="">Não mapear</option>{sheet.headers.map((header)=><option value={header} key={header}>{header}</option>)}</Select></label>)}</div><details className="mt-4 rounded-lg border border-slate-100 bg-slate-50"><summary className="cursor-pointer px-3 py-2 text-[10px] font-bold text-slate-600">Ver amostra das linhas ({Math.min(sheet.rows.length,5)} de {sheet.rows.length})</summary><div className="overflow-auto border-t border-slate-100"><table className="min-w-full whitespace-nowrap text-left text-[10px]"><thead><tr className="text-slate-400"><th className="p-2">Linha</th>{sheet.headers.map((header)=><th className="p-2" key={header}>{header}</th>)}</tr></thead><tbody>{sheet.rows.slice(0,5).map((row,index)=><tr className="border-t border-slate-100 bg-white" key={index}><td className="p-2 font-bold text-slate-400">{index+2}</td>{sheet.headers.map((header)=><td className="max-w-56 overflow-hidden text-ellipsis p-2 text-slate-600" title={displayCell(row[header])} key={header}>{displayCell(row[header])}</td>)}</tr>)}</tbody></table></div></details></>}
      </div>})}</div>
      <div className="mt-4 flex items-center justify-between"><span className="text-[11px] font-semibold text-slate-600">{totals} linhas selecionadas</span><Button onClick={validate} disabled={busy||totals===0}>{busy?<RefreshCw className="animate-spin" size={15}/>:<CheckCircle2 size={15}/>}Validar e pré-visualizar</Button></div>
    </Card>}

    {issues.length>0&&<Card><CardHeader title="Validação" subtitle={`${issues.filter((issue)=>issue.severity==='error').length} erros · ${issues.filter((issue)=>issue.severity==='warning').length} avisos`}/><div className="max-h-56 space-y-2 overflow-auto">{issues.slice(0,100).map((issue,index)=><div key={`${issue.domain}-${issue.row}-${index}`} className={`rounded-lg border p-2 text-[10px] ${issue.severity==='error'?'border-red-100 bg-red-50 text-red-700':'border-amber-100 bg-amber-50 text-amber-700'}`}><strong>{importDomainLabels[issue.domain]} · linha {issue.row||'—'}</strong> — {issue.message}</div>)}</div></Card>}

    {preview&&<Card><CardHeader title="3. Pré-visualização da importação" subtitle="Nenhum dado foi gravado ainda. Revise os totais antes de confirmar."/>
      <div className="stat-strip"><div><span>Total de linhas</span><strong>{preview.totalRows}</strong></div><div><span>Novas</span><strong>{Object.values(preview.inserts).reduce((sum,value)=>sum+Number(value),0)}</strong></div><div><span>Atualizações</span><strong>{Object.values(preview.updates).reduce((sum,value)=>sum+Number(value),0)}</strong></div><div><span>Erros</span><strong>{issues.filter((issue)=>issue.severity==='error').length}</strong></div></div>
      <div className="mt-4 overflow-auto"><table className="w-full text-left text-[10px]"><thead><tr className="border-b text-slate-400"><th className="p-2">Domínio</th><th className="p-2">Novas linhas</th><th className="p-2">Atualizações</th><th className="p-2">Total</th></tr></thead><tbody>{importDomains.filter((domain)=>(preview.inserts[domain]??0)+(preview.updates[domain]??0)>0).map((domain)=><tr key={domain} className="border-b border-slate-100"><td className="p-2 font-semibold">{importDomainLabels[domain]}</td><td className="p-2 text-emerald-700">{preview.inserts[domain]??0}</td><td className="p-2 text-sky-700">{preview.updates[domain]??0}</td><td className="p-2">{(preview.inserts[domain]??0)+(preview.updates[domain]??0)}</td></tr>)}</tbody></table></div>
      <div className="mt-4 flex justify-end"><Button onClick={confirmImport} disabled={busy||issues.some((issue)=>issue.severity==='error')}>{busy?<RefreshCw className="animate-spin" size={15}/>:<Database size={15}/>}Confirmar importação no Supabase</Button></div>
    </Card>}

    <Card><CardHeader title="Histórico de importações" subtitle="Últimas cargas executadas no Supabase; o arquivo original não é armazenado."/>{history.length===0?<p className="text-[10px] text-slate-400">Nenhuma importação registrada.</p>:<div className="space-y-2">{history.map((job)=><div key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 text-[10px]"><div><strong className="block text-slate-700">{job.fileName}</strong><span className="text-slate-400">{job.createdByName} · {formatDate(job.createdAt)}</span></div><div className="flex items-center gap-2"><span>{job.totalRows} linhas</span><Badge tone={job.status==='completed'?'green':'red'}>{job.status==='completed'?'Concluída':'Falhou'}</Badge></div></div>)}</div>}</Card>

    {canReset&&<Card className="border-red-200"><CardHeader title="Limpar dados de teste" subtitle="Remove os dados operacionais do Supabase, preservando usuários, departamentos, squads e membros."/>
      {!resetPreview?.enabled?<div className="rounded-lg bg-slate-50 p-3 text-[10px] text-slate-500">A limpeza está desabilitada no backend para este ambiente.</div>:<><div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-3">{Object.entries(resetPreview.counts).map(([key,value])=><div key={key} className="rounded-lg border border-red-100 bg-red-50 p-2"><span className="block text-[9px] uppercase text-red-500">{key}</span><strong className="text-sm text-red-800">{value}</strong></div>)}</div><div className="rounded-lg border border-red-200 bg-red-50 p-3 text-[10px] text-red-700"><AlertTriangle size={15} className="mb-1"/>Esta ação não pode ser desfeita. Digite <strong>LIMPAR DADOS DE TESTE</strong>.</div><div className="mt-3 flex flex-col gap-2 sm:flex-row"><Input value={confirmation} onChange={(event)=>setConfirmation(event.target.value)} placeholder="LIMPAR DADOS DE TESTE"/><Button variant="danger" onClick={runReset} disabled={busy||confirmation!=='LIMPAR DADOS DE TESTE'}><Trash2 size={15}/>Excluir dados no Supabase</Button></div></>}
    </Card>}
  </div>
}
