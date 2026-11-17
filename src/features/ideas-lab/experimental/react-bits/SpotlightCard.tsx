import { useRef, type CSSProperties, type HTMLAttributes, type PointerEvent } from 'react'
import './SpotlightCard.css'

// Source: https://github.com/DavidHDev/react-bits/tree/d01aa914dcbe76da8b2923ebf872b5c8b1066e4c/src/ts-default/Components/SpotlightCard
// React Bits SpotlightCard. Pointer tracking and reduced-motion behavior are retained;
// theme inputs were narrowed to keep its styles inside the Idea Lab.
type Props = HTMLAttributes<HTMLDivElement> & { spotlightColor?: string }

export default function SpotlightCard({ children, className = '', spotlightColor = '#b9f77b', style, onPointerMove, ...rest }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const track = (event: PointerEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect()
    if (rect && ref.current) {
      ref.current.style.setProperty('--spotlight-x', `${event.clientX - rect.left}px`)
      ref.current.style.setProperty('--spotlight-y', `${event.clientY - rect.top}px`)
    }
    onPointerMove?.(event)
  }
  return <div ref={ref} className={`spotlight-card${className ? ` ${className}` : ''}`} onPointerMove={track} data-component-source="react-bits:spotlight-card" style={{ '--spotlight-card-surface': '#0d1514', '--spotlight-card-shadow': '0 24px 48px -24px rgba(0,0,0,.6)', '--spotlight-color': spotlightColor, ...style } as CSSProperties} {...rest}><span className="spotlight-card__light" aria-hidden="true"/>{children}<span className="spotlight-card__border" aria-hidden="true"/></div>
}
