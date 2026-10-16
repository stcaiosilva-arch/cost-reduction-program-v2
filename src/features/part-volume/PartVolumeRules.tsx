import { useState } from 'react'
import toast from 'react-hot-toast'
import { dataService } from '../../services'
import { useAuth } from '../../app/providers/AuthProvider'
import { Field, Input, Select } from '../../components/forms/Fields'
import { Button } from '../../components/ui/Button'
import { volumeDimensions,extraDimensions,type PartVolumeMappingRule } from '../../types/part-volume'
const blank=():PartVolumeMappingRule=>({id:crypto.randomUUID(),kind:'alias',dimension:'transmission',sourceValue:'',normalizedValue:'',targetValue:'',share:null,active:true,priority:0,notes:'',updatedAt:''})
export function PartVolumeRules({rules,reload,onChange}:{rules:PartVolumeMappingRule[];reload:()=>Promise<void>;onChange:()=>void}) {
  const {profile}=useAuth(),[rule,setRule]=useState(blank),[busy,setBusy]=useState(false)
  const save=async()=>{if(!profile)return;setBusy(true);try{await dataService.savePartVolumeMapping(rule,profile);setRule(blank());await reload();onChange();toast.success('Regra salva.')}catch(e){toast.error(e instanceof Error?e.message:String((e as {message?:string})?.message??e))}finally{setBusy(false)}}
  return <details><summary>Mapping rules e premissas</summary><p>Sem equivalências automáticas. Cadastre aliases comprovados nos dados ou shares com origem documentada. Regras ativas com maior prioridade prevalecem.</p>
    <div className="pv-form-grid"><Field label="Tipo de regra"><Select value={rule.kind} onChange={e=>setRule({...rule,kind:e.target.value as 'alias'|'share'})}><option value="alias">Alias / equivalência</option><option value="share">Share / premissa</option></Select></Field>
      <Field label="Dimensão"><Select value={rule.dimension} onChange={e=>setRule({...rule,dimension:e.target.value as PartVolumeMappingRule['dimension']})}>{[...volumeDimensions,...extraDimensions].map(d=><option key={d}>{d}</option>)}</Select></Field>
      <Field label="Valor PPL"><Input value={rule.sourceValue} onChange={e=>setRule({...rule,sourceValue:e.target.value})}/></Field>
      {rule.kind==='alias'?<><Field label="Valor normalizado"><Input value={rule.normalizedValue} onChange={e=>setRule({...rule,normalizedValue:e.target.value})}/></Field><Field label="Valor BP"><Input value={rule.targetValue} onChange={e=>setRule({...rule,targetValue:e.target.value})}/></Field></>:<Field label="Share (0 a 1)"><Input type="number" min="0" max="1" step="0.01" value={rule.share??''} onChange={e=>setRule({...rule,share:e.target.value===''?null:Number(e.target.value)})}/></Field>}
      <Field label="Prioridade"><Input type="number" value={rule.priority} onChange={e=>setRule({...rule,priority:Number(e.target.value)})}/></Field><Field label="Origem / justificativa"><Input value={rule.notes} onChange={e=>setRule({...rule,notes:e.target.value})}/></Field>
      <label><input type="checkbox" checked={rule.active} onChange={e=>setRule({...rule,active:e.target.checked})}/> Ativa</label>
    </div><Button onClick={()=>void save()} disabled={busy}>{busy?'Salvando…':'Salvar regra'}</Button><Button variant="ghost" onClick={()=>setRule(blank())}>Nova regra</Button>
    <ul>{rules.map(r=><li key={r.id}><button onClick={()=>setRule(r)}>{r.dimension}: {r.sourceValue} → {r.kind==='share'?r.share:r.normalizedValue} · {r.active?'ativa':'inativa'} · Editar</button></li>)}</ul>
  </details>
}
