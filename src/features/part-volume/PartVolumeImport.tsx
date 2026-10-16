import { useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../app/providers/AuthProvider'
import { usePermissions } from '../../hooks/usePermissions'
import { dataService } from '../../services'
import { cellText,type ImportMatrix } from '../../lib/import/workbook'
import { defaultImportOptions,type VolumeImportOptions } from '../../lib/part-volume/workbook'
import { volumeDimensions,extraDimensions,type PartVolumeImportPreview,type PartVolumeImportJob } from '../../types/part-volume'
import { Field,Input,Select } from '../../components/forms/Fields'
import { Button } from '../../components/ui/Button'

export function PartVolumeImport({reload,onChange,imports}:{reload:()=>Promise<void>;onChange:()=>void;imports:PartVolumeImportJob[]}) {
  const {profile}=useAuth(),{can}=usePermissions()
  const [file,setFile]=useState<File|null>(null),[sheets,setSheets]=useState<ImportMatrix[]>([]),[sheetIndex,setSheetIndex]=useState(0)
  const [options,setOptions]=useState(defaultImportOptions),[preview,setPreview]=useState<PartVolumeImportPreview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[accepted,setAccepted]=useState(false)
  const update=(next:VolumeImportOptions)=>{setOptions(next);setPreview(null);setAccepted(false)}
  const fail=(e:unknown)=>setError(e instanceof Error?e.message:String((e as {message?:string})?.message??e))
  const read=async(next:File|null)=>{
    setFile(next);setSheets([]);setPreview(null);setSheetIndex(0);setError('');if(!next||!profile)return
    setBusy(true);try{setSheets(await dataService.readPartVolumeFile(next,profile))}catch(e){fail(e)}finally{setBusy(false)}
  }
  const analyze=async()=>{if(!file||!profile||!sheets[sheetIndex])return;setBusy(true);setError('');try{setPreview(await dataService.previewPartVolumeImport(file,sheets[sheetIndex],options,profile));setAccepted(false)}catch(e){fail(e)}finally{setBusy(false)}}
  const commit=async()=>{if(!preview||!profile)return;setBusy(true);setError('');try{await dataService.importPartVolume(preview.payload,profile);await reload();onChange();setPreview(null);toast.success('Versão importada. Consultas passam a usar a versão mais recente.')}catch(e){fail(e)}finally{setBusy(false)}}
  const sheet=sheets[sheetIndex], header=sheet?.rows[options.headerRow-1]??[]
  return <details><summary>Importar PPL / Business Plan</summary><p>Cada importação publica uma versão completa da PPL ou do BP do ano escolhido. Linhas ausentes na nova versão deixam de participar dos cálculos. Reimportar o mesmo arquivo com o mesmo mapeamento não duplica dados.</p>
    <p><a href="/examples/part-volume-ppl.csv" download>Exemplo PPL</a> · <a href="/examples/part-volume-bp.csv" download>Exemplo BP</a>. Para o exemplo PPL: metadados na linha 1, P/NO na linha 7 e configurações na coluna 5. Os volumes mensais do exemplo BP são apenas demonstrativos.</p>
    <fieldset disabled={busy}><div className="pv-form-grid">
      <Field label="Fonte"><Select value={options.kind} onChange={e=>update({...options,kind:e.target.value as 'ppl'|'bp'})}>{can('partVolume.importPpl')&&<option value="ppl">PPL</option>}{can('partVolume.importBusinessPlan')&&<option value="bp">Business Plan</option>}</Select></Field>
      <Field label="Arquivo XLSX / CSV"><Input type="file" accept=".xlsx,.csv" onChange={e=>void read(e.target.files?.[0]??null)}/></Field>
      <Field label="Planilha"><Select value={sheetIndex} onChange={e=>{setSheetIndex(Number(e.target.value));setPreview(null)}}>{sheets.map((s,i)=><option key={s.name} value={i}>{s.name}</option>)}</Select></Field>
      <Field label={options.kind==='ppl'?'Linha P/NO':'Linha de cabeçalho BP'}><Input type="number" min="1" value={options.headerRow} onChange={e=>update({...options,headerRow:Number(e.target.value)})}/></Field>
      {options.kind==='bp'?<Field label="Ano do BP importado"><Input type="number" min="1900" max="2200" value={options.year} onChange={e=>update({...options,year:Number(e.target.value)})}/></Field>:<>
        <Field label="Linha inicial dos metadados"><Input type="number" min="1" value={options.metadataStartRow} onChange={e=>update({...options,metadataStartRow:Number(e.target.value)})}/></Field>
        <Field label="Primeira coluna de configuração (1 = A)"><Input type="number" min="1" value={options.configurationStartColumn} onChange={e=>update({...options,configurationStartColumn:Number(e.target.value)})}/></Field>
      </>}
    </div><details><summary>Mapeamento e valores ausentes</summary><p>Valores padrão só preenchem dimensões sem informação. Use ANY apenas quando houver evidência de aplicação universal; UNKNOWN, EMPTY e NOT_APPLICABLE possuem significados distintos. BT/EC/ET não são convertidos automaticamente para Body/Engine/Transmission.</p>
      <p>Os nomes amigáveis das colunas são tratados como trim quando não houver metadado Trim. Cabeçalhos apenas descritivos precisam de uma linha Trim com ANY comprovado. Você pode indicar abaixo a linha que representa cada dimensão.</p>
      <div className="pv-form-grid">{volumeDimensions.map(d=><Field key={d} label={`Padrão ${d}`}><Input value={options.defaults[d]} onChange={e=>update({...options,defaults:{...options.defaults,[d]:e.target.value}})}/></Field>)}</div>
      {options.kind==='ppl'&&<div className="pv-form-grid">{[...volumeDimensions,...extraDimensions].map(d=><Field key={d} label={`Linha de metadado ${d}`}><Input type="number" min={options.metadataStartRow} max={options.headerRow} placeholder="Detectar" value={options.metadataRows?.[d]??''} onChange={e=>update({...options,metadataRows:{...options.metadataRows,[d]:e.target.value?Number(e.target.value):undefined}})}/></Field>)}</div>}
      {sheet&&<div className="pv-form-grid">{(options.kind==='ppl'?['partNumber','partName','supplier','eoNumber']: [...volumeDimensions,...extraDimensions,'total']).map(d=><Field key={d} label={`Coluna ${d}`}><Select value={options.columns?.[d as keyof NonNullable<VolumeImportOptions['columns']>]??''} onChange={e=>update({...options,columns:{...options.columns,[d]:e.target.value?Number(e.target.value):undefined}})}><option value="">Detectar automaticamente</option>{header.map((h,i)=><option key={i} value={i+1}>{i+1}: {cellText(h)||'sem nome'}</option>)}</Select></Field>)}</div>}
    </details>
    {options.kind==='ppl'&&<label className="pv-checkbox"><input type="checkbox" checked={options.coverageComplete} onChange={e=>update({...options,coverageComplete:e.target.checked})}/> Confirmo que as colunas PPL representam todas as configurações do escopo BP. Isso permite comprovar cobertura integral por trims.</label>}
    {sheet&&<details><summary>Amostra do arquivo · números de linha</summary><div className="pv-table-wrap"><table><tbody>{sheet.rows.slice(0,Math.max(10,Math.min(options.headerRow+3,30))).map((r,i)=><tr key={i}><th>{i+1}</th>{r.slice(0,15).map((v,c)=><td key={c}>{cellText(v)}</td>)}</tr>)}</tbody></table></div></details>}
    <Button disabled={!sheet} onClick={()=>void analyze()}>Gerar preview</Button>
    {error&&<p role="alert">{error}</p>}
    {preview&&<section><h3>Preview da importação</h3><p>{preview.inserts} inclusões · {preview.updates} atualizações de chave · {preview.payload.configurations.length} configurações · {preview.payload.applications.length} aplicações.</p>
      <p>Uma versão completa será publicada; versões anteriores permanecem identificadas no histórico.</p>
      {preview.errors.map((e,i)=><p role="alert" key={i}>{e}</p>)}{preview.warnings.map((w,i)=><p className="pv-warnings" key={i}>{w}</p>)}
      <div className="pv-table-wrap"><table><tbody>{(options.kind==='ppl'?preview.payload.applications:preview.payload.businessPlan).slice(0,8).map(r=><tr key={r.id}><td><code>{JSON.stringify(r)}</code></td></tr>)}</tbody></table></div>
      {preview.warnings.length>0&&<label><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> Revisei os warnings</label>}
      <Button disabled={preview.errors.length>0||(preview.warnings.length>0&&!accepted)} onClick={()=>void commit()}>Confirmar importação</Button>
    </section>}</fieldset>{busy&&<p role="status">Processando…</p>}
    <details><summary>Histórico de importações</summary><ul>{imports.map(j=><li key={j.id}>{j.kind.toUpperCase()} {j.year??''} · {j.fileName} · {j.importedAt} · {j.importedBy} · {j.rowCount} registros · {j.configurationCount} configurações · {j.applicationCount} aplicações · {j.status} · {j.warnings.length} warnings · versão {j.id}</li>)}</ul></details>
  </details>
}
