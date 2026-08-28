import { useMemo, useState } from 'react'
import { ArrowRight, Lightbulb, Sparkles, TrendingUp, Users } from 'lucide-react'
import { cn } from '../../lib/utils/formatters'
import type { Squad } from '../../types/domain'

interface SquadDirectoryProps {
  squads: Squad[]
  onSelectSquad: (squad: Squad) => void
  className?: string
}

const ALL_DEPARTMENTS = 'all'

function DepartmentFilter({ label, value, count, active, onSelect }: {
  label: string
  value: string
  count: number
  active: boolean
  onSelect: (value: string) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${label}: ${count} ${count === 1 ? 'Squad' : 'Squads'}`}
      onClick={() => onSelect(value)}
      className={cn(
        'inline-flex min-h-8 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition-colors',
        'outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2',
        active
          ? 'bg-[#002c5f] text-white shadow-sm'
          : 'bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-sky-800',
      )}
    >
      {label}
      <span className={cn(
        'inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[9px] tabular-nums',
        active ? 'bg-white/20 text-white' : 'bg-white text-slate-500',
      )}>
        {count}
      </span>
    </button>
  )
}

function SquadRow({ squad, onSelect }: { squad: Squad; onSelect: (squad: Squad) => void }) {
  const isFeatured = squad.performance >= 60

  return (
    <li className="border-b border-slate-100 last:border-b-0">
      <button
        type="button"
        onClick={() => onSelect(squad)}
        aria-label={`Abrir ${squad.name}`}
        className={cn(
          'group flex w-full flex-col gap-4 px-4 py-5 text-left transition-colors sm:flex-row sm:items-center sm:gap-6 sm:px-6',
          'outline-none hover:bg-sky-50/40 focus-visible:bg-sky-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500',
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-800 transition-colors group-hover:text-sky-800 sm:text-base">
              {squad.name}
            </h3>
            {isFeatured && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-100 bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-700">
                <Sparkles size={10} aria-hidden="true" />
                Destaque
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Liderado por {squad.leader}</p>
          <p className="mt-1 truncate text-[10px] text-slate-400">
            {squad.departments.length > 0 ? squad.departments.join(' · ') : 'Sem departamento informado'}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap sm:justify-end">
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
            <TrendingUp size={11} aria-hidden="true" />
            {squad.performance}% da meta
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-100 bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-700">
            <Users size={11} aria-hidden="true" />
            {squad.members.length} membros
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">
            <Lightbulb size={11} aria-hidden="true" />
            {squad.ideasCount} ideias
          </span>
          <span className="ml-auto grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition-all group-hover:bg-[#002c5f] group-hover:text-white sm:ml-2">
            <ArrowRight size={14} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </button>
    </li>
  )
}

export function SquadDirectory({ squads, onSelectSquad, className }: SquadDirectoryProps) {
  const [selectedDepartment, setSelectedDepartment] = useState(ALL_DEPARTMENTS)

  const departments = useMemo(
    () => [...new Set(squads.flatMap((squad) => squad.departments).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [squads],
  )
  const activeDepartment = departments.includes(selectedDepartment) ? selectedDepartment : ALL_DEPARTMENTS
  const filteredSquads = activeDepartment === ALL_DEPARTMENTS
    ? squads
    : squads.filter((squad) => squad.departments.includes(activeDepartment))
  const squadCountFor = (department: string) => department === ALL_DEPARTMENTS
    ? squads.length
    : squads.filter((squad) => squad.departments.includes(department)).length

  return (
    <section className={cn('mt-5', className)} aria-labelledby="squad-directory-title">
      <div className="mb-6 space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-[10px] font-bold text-sky-800">
          <Sparkles size={11} aria-hidden="true" />
          Diretório de Squads
        </span>
        <div>
          <h2 id="squad-directory-title" className="text-xl font-bold tracking-tight text-[#102b49] sm:text-2xl">
            Grupos multidisciplinares do programa
          </h2>
          <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-slate-500 sm:text-xs">
            Filtre por departamento e acesse os indicadores, integrantes e portfólio de cada Squad.
          </p>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" aria-label="Filtrar Squads por departamento">
        <DepartmentFilter label="Todos" value={ALL_DEPARTMENTS} count={squadCountFor(ALL_DEPARTMENTS)} active={activeDepartment === ALL_DEPARTMENTS} onSelect={setSelectedDepartment} />
        {departments.map((department) => (
          <DepartmentFilter
            key={department}
            label={department}
            value={department}
            count={squadCountFor(department)}
            active={activeDepartment === department}
            onSelect={setSelectedDepartment}
          />
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_5px_20px_rgba(15,40,70,0.06)]">
        {filteredSquads.length > 0 ? (
          <ul role="list">
            {filteredSquads.map((squad) => <SquadRow key={squad.id} squad={squad} onSelect={onSelectSquad} />)}
          </ul>
        ) : (
          <div className="flex min-h-52 flex-col items-center justify-center gap-3 px-5 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-slate-100 text-slate-500">
              <Users size={18} aria-hidden="true" />
            </span>
            <strong className="text-xs text-slate-700">Nenhum Squad encontrado</strong>
            <p className="max-w-sm text-[10px] text-slate-500">Não há Squads disponíveis para o departamento selecionado.</p>
          </div>
        )}
      </div>
    </section>
  )
}
