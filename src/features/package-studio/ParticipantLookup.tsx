import { randomUUID } from '../../lib/utils/uuid'
import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, Search, UserRound } from 'lucide-react'
import { studioService } from '../../services/studio.service'
import type { PackageParticipant } from '../../lib/package/participants'

interface Props { value?: PackageParticipant; onChange: (participant: PackageParticipant | undefined) => void; initialName?: string; initialHmc?: string }
export function ParticipantLookup({value,onChange,initialName='',initialHmc=''}:Props) {
  const id=useId(),input=useRef<HTMLInputElement>(null),requestSequence=useRef(0)
  const [typedQuery,setTypedQuery]=useState<string|null>(null),[open,setOpen]=useState(false),[results,setResults]=useState<PackageParticipant[]>([]),[index,setIndex]=useState(0),[searching,setSearching]=useState(false),[error,setError]=useState('')
  const manual=value?.sourceVersion==='manual-local',query=typedQuery??(!manual?value?.name??'':'')
  const select=(participant:PackageParticipant)=>{requestSequence.current++;onChange(participant);setTypedQuery(null);setOpen(false);setResults([]);setError('');setSearching(false)}
  useEffect(()=>{
    const request=++requestSequence.current
    if(!open||!query.trim()){setResults([]);setSearching(false);return}
    let current=true;setSearching(true);setError('')
    void studioService.searchParticipants(query).then(rows=>{
      if(!current||request!==requestSequence.current)return
      const exact=rows.filter(p=>p.hmc===query.trim())
      if(exact.length===1){onChange(exact[0]);setTypedQuery(null);setOpen(false);setResults([])}else{setResults(rows);setIndex(0)}
    }).catch(()=>{if(current&&request===requestSequence.current)setError('Não foi possível consultar a lista. Tente novamente ou preencha manualmente.')})
      .finally(()=>{if(current&&request===requestSequence.current)setSearching(false)})
    return()=>{current=false}
  },[query,open,onChange])
  const updateManual=(patch:Partial<PackageParticipant>)=>{if(value)onChange({...value,...patch})}
  const switchManual=()=>{requestSequence.current++;setOpen(false);setTypedQuery(null);setResults([]);onChange({id:`manual-${randomUUID()}`,name:value?.name??initialName,hmc:value?.hmc??(initialHmc||null),department:value?.department??'',squadId:value?.squadId??'',squadCode:value?.squadCode??'',isScrumMaster:false,aliases:[],sourceVersion:'manual-local'})}
  return <div className="ps-participant">
    <div className="ps-section-label"><span className="ps-section-icon"><UserRound size={18}/></span><strong>Quem está propondo?</strong><span>Relação local dos Squads</span></div>
    {!manual&&<div className="ps-participant-search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false)}}>
      <label className="ps-field" htmlFor={`${id}-input`}><span>Busque seu nome ou HMC *</span><div className="ps-search-input"><Search size={17}/><input ref={input} id={`${id}-input`} role="combobox" aria-autocomplete="list" aria-expanded={open&&results.length>0} aria-controls={`${id}-results`} aria-activedescendant={open&&results[index]?`${id}-option-${index}`:undefined} aria-describedby={`${id}-help`} value={query} autoComplete="off" placeholder="Comece a digitar seu nome ou HMC" onFocus={()=>{if(!value)setOpen(true)}} onChange={e=>{setTypedQuery(e.target.value);setOpen(true);onChange(undefined)}} onKeyDown={e=>{
        if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setIndex(i=>Math.min(i+1,results.length-1))}
        if(e.key==='ArrowUp'){e.preventDefault();setIndex(i=>Math.max(0,i-1))}
        if(e.key==='Enter'&&open&&results[index]){e.preventDefault();select(results[index])}
        if(e.key==='Escape'){e.preventDefault();setOpen(false)}
      }}/></div></label>
      {open&&results.length>0&&<ul id={`${id}-results`} role="listbox" aria-label="Participantes encontrados" className="ps-participant-options">{results.map((p,i)=><li key={p.id} id={`${id}-option-${i}`} role="option" aria-selected={index===i} onMouseDown={e=>e.preventDefault()} onClick={()=>select(p)} onMouseEnter={()=>setIndex(i)}><div><strong>{p.name}</strong><span>{p.hmc?`HMC ${p.hmc}`:'HMC pendente'} · Squad {p.squadCode} · {p.department}</span></div>{p.isScrumMaster&&<small>Scrum Master</small>}</li>)}</ul>}
      <small id={`${id}-help`} className="ps-helper">Selecione uma sugestão para preencher seus dados. A busca aceita partes do nome e pequenas diferenças de digitação.</small>
      {open&&query&&!searching&&!results.length&&!error&&<p role="status" className="ps-helper">Nenhum participante encontrado. Confira o nome ou use o preenchimento manual.</p>}
      {searching&&<span className="ps-helper" role="status">Buscando na relação local…</span>}{error&&<p className="ps-error" role="alert">{error}</p>}
    </div>}
    {value&&!manual&&<div className="ps-participant-confirmation" role="status"><CheckCircle2 size={21}/><div><strong>{value.name}</strong><span>Squad {value.squadCode} · {value.department}{value.isScrumMaster?' · Scrum Master':''}</span><small>{value.hmc?`HMC ${value.hmc}`:'HMC pendente · você pode continuar normalmente'}</small><small>Relação fornecida em 14/10/2026 · dados preservados na proposta</small></div><button type="button" className="ps-text-button" onClick={()=>{onChange(undefined);setTypedQuery('');setOpen(true);input.current?.focus()}}>Trocar</button></div>}
    {value&&<div className="ps-grid ps-participant-fields"><label className="ps-field"><span>Nome do colaborador *</span><input value={value.name} readOnly={!manual} onChange={e=>updateManual({name:e.target.value})}/></label><label className="ps-field"><span>HMC / matrícula <em>Opcional</em></span><input value={value.hmc??''} readOnly={!manual} inputMode="numeric" placeholder="HMC pendente" onChange={e=>updateManual({hmc:e.target.value||null})}/><small>HMC pendente não impede o envio nem o Excel.</small></label><label className="ps-field"><span>Área *</span><input value={value.department} readOnly={!manual} onChange={e=>updateManual({department:e.target.value})}/></label><label className="ps-field"><span>Squad *</span>{manual?<select value={value.squadCode} onChange={e=>updateManual({squadCode:e.target.value,squadId:e.target.value?`squad-${Number(e.target.value)}`:''})}><option value="">Selecione</option>{Array.from({length:8},(_,i)=>String(i+1).padStart(2,'0')).map(s=><option key={s} value={s}>Squad {s}</option>)}</select>:<input value={`Squad ${value.squadCode}`} readOnly/>}</label></div>}
    {manual?<><p className="ps-helper">Identificação preenchida manualmente. Não foi consultado um cadastro corporativo.</p><button type="button" className="ps-text-button" onClick={()=>{onChange(undefined);setTypedQuery('');setOpen(true);requestAnimationFrame(()=>input.current?.focus())}}>Voltar à busca de participantes</button></>:<button type="button" className="ps-text-button" onClick={switchManual}>Não encontrei meu nome · preencher manualmente</button>}
  </div>
}
