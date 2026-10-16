import { useId, useState } from 'react'
import { packagingVariants, searchPackaging, type PackagingRecord, type PackagingReference } from '../../lib/package/packaging'

export function PackagingLookup({reference,onSelect}:{reference?:PackagingReference;onSelect:(record:PackagingRecord)=>void}) {
  const id=useId(),[query,setQuery]=useState(''),[open,setOpen]=useState(false),[index,setIndex]=useState(0)
  const results=searchPackaging(query)
  const select=(r:PackagingRecord)=>{onSelect(r);setQuery('');setOpen(false);setIndex(0)}
  return <div className="ps-participant-lookup">
    <label className="ps-field" htmlFor={id}><span>Buscar peça por Part Number ou nome</span>
      <input id={id} role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={open&&results.length>0} aria-controls={`${id}-options`} aria-activedescendant={open&&results[index]?`${id}-${index}`:undefined} value={query} placeholder="Digite o PN ou parte do nome" onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)} onChange={e=>{setQuery(e.target.value);setIndex(0);setOpen(true)}} onKeyDown={e=>{if(e.key==='Escape')setOpen(false);if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setIndex(i=>Math.min(i+1,results.length-1))}if(e.key==='ArrowUp'){e.preventDefault();setIndex(i=>Math.max(0,i-1))}if(e.key==='Enter'&&open&&results[index]){e.preventDefault();select(results[index])}}}/>
      <small>Selecione uma sugestão ou preencha os campos manualmente.</small>
    </label>
    {open&&results.length>0&&<ul id={`${id}-options`} role="listbox" aria-label="Peças encontradas" className="ps-participant-options">{results.map((r,i)=><li key={r.id} id={`${id}-${i}`} role="option" aria-selected={index===i} onMouseDown={e=>e.preventDefault()} onClick={()=>select(r)}><div><strong>{r.partNumber} · {r.partName}</strong><span>{r.application} · Centro {r.center} · Case {r.caseCode} · {r.case.length} × {r.case.width} × {r.case.height} mm</span></div></li>)}</ul>}
    {open&&query.trim()&&!results.length&&<p role="status">Nenhuma peça encontrada. Você pode preencher manualmente.</p>}
    {reference&&<div className="ps-box-details"><strong>Referência de embalagem · {reference.record.partNumber}</strong><p>{reference.record.application} · Centro {reference.record.center} · Middle box {reference.record.boxCode} · Case {reference.record.caseCode}</p><small>Aplicação: {reference.record.applyDate||'não informada'} · Base {reference.version}. Dados podem ser corrigidos abaixo.</small>{packagingVariants(reference.record.partNumber).length>1&&<label className="ps-field"><span>Variante de embalagem (mais recente sugerida)</span><select value={reference.record.id} onChange={e=>{const r=packagingVariants(reference.record.partNumber).find(r=>r.id===e.target.value);if(r)select(r)}}>{packagingVariants(reference.record.partNumber).map(r=><option key={r.id} value={r.id}>{r.application} · {r.center} · {r.applyDate||'Sem data'} · {r.boxCode} / {r.caseCode} · {r.case.length}×{r.case.width}×{r.case.height} mm</option>)}</select></label>}</div>}
  </div>
}
