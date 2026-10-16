import { useId, type CSSProperties, type KeyboardEvent } from 'react'

type WheelOption<T extends string> = { value: T; label: string }

type WheelFilterProps<T extends string> = {
  label: string
  value: T
  options: readonly WheelOption<T>[]
  onChange: (value: T) => void
  variant?: 'compact' | 'side'
}

export function WheelFilter<T extends string>({ label, value, options, onChange, variant = 'compact' }: WheelFilterProps<T>) {
  const id = useId()
  const currentIndex = Math.max(options.findIndex((option) => option.value === value), 0)
  const select = (index: number) => onChange(options[(index + options.length) % options.length].value)
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Home') return select(0)
    if (event.key === 'End') return select(options.length - 1)
    select(currentIndex + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1))
  }

  return <div className={`wheel-filter wheel-filter-${variant}`}>
    {variant === 'side' && <span className="wheel-filter-hint" aria-hidden="true">Passe para filtrar</span>}
    <span id={`${id}-label`} className="wheel-filter-caption">{label}</span>
    <button type="button" className="wheel-filter-control" onClick={() => select(currentIndex + 1)} onKeyDown={handleKeyDown} aria-labelledby={`${id}-label ${id}-value`} aria-roledescription="seletor giratório" title="Clique para girar. Use também as setas para escolher.">
      <span className="wheel-filter-glass" aria-hidden="true" />
      <span className="wheel-filter-live" id={`${id}-value`} aria-live="polite">{options[currentIndex].label}</span>
      <span className="wheel-filter-options" aria-hidden="true">
        {options.map((option, index) => {
          const distance = index - currentIndex
          const wrappedDistance = distance > options.length / 2 ? distance - options.length : distance < -options.length / 2 ? distance + options.length : distance
          return <span key={option.value} className={wrappedDistance === 0 ? 'wheel-filter-option active' : 'wheel-filter-option'} style={{ '--wheel-position': wrappedDistance } as CSSProperties}>
            <small>{String(index + 1).padStart(2, '0')}</small><strong>{option.label}</strong>
          </span>
        })}
      </span>
    </button>
  </div>
}
