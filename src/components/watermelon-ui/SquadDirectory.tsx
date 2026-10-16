import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, ChevronDown, Lightbulb, Search, SlidersHorizontal, Sparkles, TrendingUp, Users, X } from 'lucide-react'
import { cn, formatDate } from '../../lib/utils/formatters'
import type { Squad, SquadMember } from '../../types/domain'

interface SquadDirectoryProps {
  squads: Squad[]
  onSelectSquad: (squad: Squad) => void
  className?: string
}

type DirectoryView = 'squads' | 'people'
interface PersonSquad { id: string; name: string; joinedAt: string }
interface PersonRow { id: string; name: string; departments: string[]; roles: string[]; squads: PersonSquad[]; joinedAt: string }

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim()
const memberKey = (member: SquadMember) => member.profileId ? `profile:${member.profileId}` : `legacy:${normalize(member.name)}:${normalize(member.department)}`
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

function SegmentedControl({ value, onChange }: { value: DirectoryView; onChange: (view: DirectoryView) => void }) {
  const tabs: Array<{ value: DirectoryView; label: string; icon: typeof Users }> = [
    { value: 'squads', label: 'Squads', icon: Sparkles },
    { value: 'people', label: 'Pessoas', icon: Users },
  ]
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    const direction = event.key === 'ArrowRight' ? 1 : -1
    const target = tabs[(index + direction + tabs.length) % tabs.length]
    onChange(target.value)
    document.getElementById(`squad-directory-tab-${target.value}`)?.focus()
  }

  return <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-slate-200 bg-white p-1.5 shadow-[0_14px_30px_-22px_rgba(15,40,70,.45)]" role="tablist" aria-label="Visualização do diretório">
    {tabs.map((tab, index) => {
      const Icon = tab.icon
      const active = value === tab.value
      return <button id={`squad-directory-tab-${tab.value}`} key={tab.value} type="button" role="tab" aria-selected={active} aria-controls={`squad-directory-panel-${tab.value}`} tabIndex={active ? 0 : -1} onClick={() => onChange(tab.value)} onKeyDown={(event) => handleKeyDown(event, index)} className={cn('inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[11px] font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2', active ? 'bg-[#002c5f] text-white shadow-[0_8px_18px_-10px_rgba(0,44,95,.7)]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800')}>
        <Icon size={14} aria-hidden="true" />{tab.label}
      </button>
    })}
  </div>
}

function SquadCard({ squad, onSelect }: { squad: Squad; onSelect: (squad: Squad) => void }) {
  const activeMembers = squad.members.filter((member) => member.active)
  return <button type="button" onClick={() => onSelect(squad)} aria-label={`Abrir ${squad.name}`} className="group flex min-h-72 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-[0_8px_25px_rgba(15,40,70,.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-[0_16px_35px_rgba(15,70,110,.11)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2">
    <div className="h-1 w-full bg-gradient-to-r from-[#002c5f] via-[#0066b3] to-sky-400" />
    <div className="flex w-full flex-1 flex-col p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0"><span className="text-[9px] font-extrabold uppercase tracking-[.12em] text-sky-700">Squad ativo</span><h3 className="mt-1 truncate text-base font-extrabold text-[#102b49] transition-colors group-hover:text-sky-700">{squad.name}</h3><p className="mt-1 text-[10px] text-slate-500">Liderado por {squad.leader}</p></div>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 transition-colors group-hover:bg-[#002c5f] group-hover:text-white"><ArrowRight size={16} aria-hidden="true" /></span>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">{(squad.departments.length ? squad.departments : ['Sem departamento']).map((department) => <span key={department} className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-600">{department}</span>)}</div>
      <div className="mt-5 flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-slate-600"><Users size={14} className="text-sky-700"/><span className="text-[10px] font-bold">{activeMembers.length} {activeMembers.length === 1 ? 'pessoa' : 'pessoas'}</span></div>
        <div className="flex -space-x-2" aria-hidden="true">{activeMembers.slice(0, 4).map((member) => <span key={member.id} className="grid size-7 place-items-center rounded-full border-2 border-white bg-sky-100 text-[8px] font-extrabold text-sky-800">{initials(member.name)}</span>)}</div>
      </div>
      <div className="mt-3 flex flex-1 flex-wrap content-start gap-1.5" aria-label={`Integrantes de ${squad.name}`}>{activeMembers.length ? activeMembers.map((member) => <span key={member.id} className="rounded-md border border-slate-100 bg-slate-50 px-2 py-1 text-[9px] font-semibold text-slate-600">{member.name}</span>) : <span className="text-[10px] text-slate-400">Nenhum membro ativo</span>}</div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-emerald-50 px-3 py-2.5"><span className="flex items-center gap-1 text-[8px] font-bold uppercase text-emerald-700"><TrendingUp size={10}/>Performance</span><strong className="mt-1 block text-sm text-emerald-800">{squad.performance}%</strong></div>
        <div className="rounded-xl bg-sky-50 px-3 py-2.5"><span className="flex items-center gap-1 text-[8px] font-bold uppercase text-sky-700"><Lightbulb size={10}/>Ideias</span><strong className="mt-1 block text-sm text-sky-800">{squad.ideasCount}</strong></div>
      </div>
    </div>
  </button>
}

function EmptyDirectory({ filtered }: { filtered?: boolean }) {
  return <div className="flex min-h-60 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white px-5 text-center">
    <span className="grid size-11 place-items-center rounded-full bg-slate-100 text-slate-500"><Users size={19} aria-hidden="true" /></span>
    <strong className="text-xs text-slate-700">{filtered ? 'Nenhuma pessoa encontrada' : 'Nenhum membro ativo no programa'}</strong>
    <p className="max-w-sm text-[10px] leading-relaxed text-slate-500">{filtered ? 'Revise a busca ou limpe os filtros de Squad.' : 'Os membros ativos aparecerão aqui quando forem vinculados aos Squads.'}</p>
  </div>
}

function PeopleDirectory({ squads, onSelectSquad }: { squads: Squad[]; onSelectSquad: (squad: Squad) => void }) {
  const [query, setQuery] = useState('')
  const [filterQuery, setFilterQuery] = useState('')
  const [selectedSquads, setSelectedSquads] = useState<string[]>([])
  const [filterOpen, setFilterOpen] = useState(false)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const filterDialogRef = useRef<HTMLDivElement>(null)
  const [filterPosition, setFilterPosition] = useState({ top: 0, left: 0 })

  const people = useMemo(() => {
    const directory = new Map<string, { id: string; name: string; departments: Set<string>; roles: Set<string>; squads: PersonSquad[]; joinedAt: string }>()
    squads.forEach((squad) => squad.members.filter((member) => member.active).forEach((member) => {
      const key = memberKey(member)
      const current = directory.get(key)
      if (current) {
        current.departments.add(member.department)
        current.roles.add(member.role)
        if (!current.squads.some((item) => item.id === squad.id)) current.squads.push({ id: squad.id, name: squad.name, joinedAt: member.joinedAt })
        if (member.joinedAt < current.joinedAt) current.joinedAt = member.joinedAt
      } else {
        directory.set(key, { id: key, name: member.name, departments: new Set([member.department]), roles: new Set([member.role]), squads: [{ id: squad.id, name: squad.name, joinedAt: member.joinedAt }], joinedAt: member.joinedAt })
      }
    }))
    return [...directory.values()].map<PersonRow>((person) => ({ ...person, departments: [...person.departments].sort(), roles: [...person.roles].sort(), squads: person.squads.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [squads])

  const visiblePeople = useMemo(() => {
    const normalizedQuery = normalize(query)
    return people.filter((person) => {
      const matchesText = !normalizedQuery || normalize([person.name, ...person.departments, ...person.roles].join(' ')).includes(normalizedQuery)
      const matchesSquad = !selectedSquads.length || person.squads.some((squad) => selectedSquads.includes(squad.id))
      return matchesText && matchesSquad
    })
  }, [people, query, selectedSquads])

  const filterSquads = useMemo(() => {
    const normalizedQuery = normalize(filterQuery)
    return squads.filter((squad) => !normalizedQuery || normalize(squad.name).includes(normalizedQuery))
  }, [filterQuery, squads])
  const squadCount = (squadId: string) => people.filter((person) => person.squads.some((squad) => squad.id === squadId)).length
  const toggleSquad = (squadId: string) => setSelectedSquads((current) => current.includes(squadId) ? current.filter((id) => id !== squadId) : [...current, squadId])
  const toggleFilter = () => {
    if (!filterOpen) {
      const rect = filterButtonRef.current?.getBoundingClientRect()
      if (rect) setFilterPosition({ top: rect.bottom + 8, left: Math.max(12, Math.min(rect.right - 288, window.innerWidth - 300)) })
    }
    setFilterOpen((open) => !open)
  }

  useEffect(() => {
    if (!filterOpen) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node
      if (!filterButtonRef.current?.contains(target) && !filterDialogRef.current?.contains(target)) setFilterOpen(false)
    }
    const closeOnEscape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setFilterOpen(false) }
    const closeOnViewportChange = () => setFilterOpen(false)
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', closeOnViewportChange)
    window.addEventListener('scroll', closeOnViewportChange, true)
    return () => { document.removeEventListener('mousedown', closeOnOutsideClick); document.removeEventListener('keydown', closeOnEscape); window.removeEventListener('resize', closeOnViewportChange); window.removeEventListener('scroll', closeOnViewportChange, true) }
  }, [filterOpen])

  if (!people.length) return <EmptyDirectory />

  return <div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <label className="flex min-h-10 min-w-[260px] flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-slate-500 shadow-sm focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-100">
        <Search size={15} aria-hidden="true" /><span className="sr-only">Buscar pessoas</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome, função ou departamento" className="w-full border-0 bg-transparent text-[11px] text-slate-700 outline-none placeholder:text-slate-400" />
        {query && <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca" className="rounded p-1 hover:bg-slate-100"><X size={13}/></button>}
      </label>
      <span className="text-[10px] font-semibold text-slate-500" aria-live="polite">{visiblePeople.length} de {people.length} pessoas</span>
    </div>
    <div className="relative overflow-visible rounded-2xl border border-slate-200 bg-white shadow-[0_8px_25px_rgba(15,40,70,.06)]">
      <div className="overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[880px] border-collapse text-[11px]" aria-label="Pessoas ativas no programa">
          <thead><tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[9px] font-extrabold uppercase tracking-[.06em] text-slate-500">
            <th scope="col" className="px-4 py-3.5">Pessoa</th><th scope="col" className="px-4 py-3.5">Departamento</th><th scope="col" className="px-4 py-3.5">Função</th>
            <th scope="col" className="relative px-4 py-3.5"><div className="relative inline-block normal-case tracking-normal">
              <button ref={filterButtonRef} type="button" aria-expanded={filterOpen} aria-haspopup="dialog" onClick={toggleFilter} className={cn('inline-flex min-h-8 items-center gap-2 rounded-lg border px-2.5 text-[10px] font-extrabold uppercase tracking-[.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500', selectedSquads.length ? 'border-sky-200 bg-sky-50 text-sky-800' : 'border-transparent text-slate-500 hover:border-slate-200 hover:bg-white')}>
                <SlidersHorizontal size={12}/>Squads{selectedSquads.length > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-[#002c5f] px-1.5 py-0.5 text-[8px] text-white">{selectedSquads.length}</span>}<ChevronDown size={11} className={cn('transition-transform', filterOpen && 'rotate-180')}/>
              </button>
              {filterOpen && createPortal(<div ref={filterDialogRef} role="dialog" aria-label="Filtrar pessoas por Squad" style={filterPosition} className="fixed z-50 w-72 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-[0_18px_45px_rgba(15,40,70,.18)]">
                <div className="mb-3 flex items-center justify-between gap-3"><div><strong className="block text-[11px] text-slate-800">Filtrar por Squad</strong><span className="text-[9px] font-normal text-slate-500">Selecione um ou mais grupos</span></div><button type="button" onClick={() => setFilterOpen(false)} aria-label="Fechar filtro" className="grid size-7 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={13}/></button></div>
                <label className="mb-2 flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-slate-400 focus-within:border-sky-400"><Search size={13}/><span className="sr-only">Buscar Squad no filtro</span><input autoFocus type="search" value={filterQuery} onChange={(event) => setFilterQuery(event.target.value)} placeholder="Buscar Squad" className="w-full border-0 bg-transparent text-[10px] font-normal text-slate-700 outline-none" /></label>
                <div className="max-h-56 space-y-1 overflow-y-auto py-1">{filterSquads.map((squad) => {
                  const checked = selectedSquads.includes(squad.id)
                  return <label key={squad.id} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-sky-50"><input type="checkbox" checked={checked} onChange={() => toggleSquad(squad.id)} className="squad-filter-checkbox"/><span className="squad-filter-checkmark" aria-hidden="true"><Check size={13}/></span><span className="min-w-0 flex-1 truncate text-[10px] font-bold text-slate-700">{squad.name}</span><span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[8px] font-bold text-slate-500">{squadCount(squad.id)}</span></label>
                })}{!filterSquads.length && <p className="px-2 py-5 text-center text-[9px] font-normal text-slate-500">Nenhum Squad encontrado.</p>}</div>
                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2"><button type="button" onClick={() => setSelectedSquads(squads.map((squad) => squad.id))} className="rounded-lg px-2 py-1.5 text-[9px] font-bold text-sky-700 hover:bg-sky-50">Selecionar todos</button><button type="button" onClick={() => setSelectedSquads([])} disabled={!selectedSquads.length} className="rounded-lg px-2 py-1.5 text-[9px] font-bold text-slate-500 hover:bg-slate-100 disabled:opacity-40">Limpar</button></div>
              </div>, document.body)}
            </div></th>
            <th scope="col" className="px-4 py-3.5">Entrada</th>
          </tr></thead>
          <tbody>{visiblePeople.map((person) => <tr key={person.id} className="border-b border-slate-100 last:border-0 hover:bg-sky-50/30">
            <td className="px-4 py-3.5"><div className="flex items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-sky-100 text-[9px] font-extrabold text-sky-800">{initials(person.name)}</span><strong className="text-[11px] text-[#183a5a]">{person.name}</strong></div></td>
            <td className="px-4 py-3.5 text-slate-600">{person.departments.join(' · ')}</td><td className="px-4 py-3.5 text-slate-600">{person.roles.join(' · ')}</td>
            <td className="px-4 py-3.5"><div className="flex flex-wrap gap-1.5">{person.squads.map((personSquad) => { const squad = squads.find((item) => item.id === personSquad.id); return <button key={personSquad.id} type="button" onClick={() => squad && onSelectSquad(squad)} className="rounded-full border border-sky-100 bg-sky-50 px-2 py-1 text-[9px] font-bold text-sky-800 hover:border-sky-300 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">{personSquad.name}</button> })}</div></td>
            <td className="whitespace-nowrap px-4 py-3.5 text-slate-500">{formatDate(person.joinedAt)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!visiblePeople.length && <div className="border-t border-slate-100"><EmptyDirectory filtered /></div>}
    </div>
  </div>
}

export function SquadDirectory({ squads, onSelectSquad, className }: SquadDirectoryProps) {
  const [view, setView] = useState<DirectoryView>('squads')
  const activeSquads = useMemo(() => squads.map((squad) => ({ ...squad, members: squad.members.filter((member) => member.active) })), [squads])
  const activePeopleCount = useMemo(() => new Set(activeSquads.flatMap((squad) => squad.members.map(memberKey))).size, [activeSquads])
  return <section className={cn('mt-5', className)} aria-labelledby="squad-directory-title">
    <div className="mb-5 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end"><div><span className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-[10px] font-bold text-sky-800"><Sparkles size={11} aria-hidden="true"/>Diretório do programa</span><h2 id="squad-directory-title" className="mt-3 text-xl font-bold tracking-tight text-[#102b49] sm:text-2xl">Squads e pessoas em uma só visão</h2><p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-slate-500 sm:text-xs">Explore os {activeSquads.length} Squads ativos e as {activePeopleCount} pessoas que fazem parte do programa.</p></div><SegmentedControl value={view} onChange={setView}/></div>
    {view === 'squads' ? <div id="squad-directory-panel-squads" role="tabpanel" aria-labelledby="squad-directory-tab-squads">{activeSquads.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">{activeSquads.map((squad) => <SquadCard key={squad.id} squad={squad} onSelect={onSelectSquad}/>)}</div> : <div className="flex min-h-60 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white text-xs text-slate-500">Nenhum Squad ativo encontrado.</div>}</div> : <div id="squad-directory-panel-people" role="tabpanel" aria-labelledby="squad-directory-tab-people"><PeopleDirectory squads={activeSquads} onSelectSquad={onSelectSquad}/></div>}
  </section>
}
