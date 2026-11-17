import { useCallback, useEffect, useRef, type ComponentPropsWithoutRef } from 'react'
import { useMotionValue, useReducedMotion, useSpring } from 'motion/react'

// Source: https://github.com/magicuidesign/magicui/blob/1ab71ddd0e5f314c16e978c702aa95de86f93fc4/apps/www/registry/magicui/number-ticker.tsx
// Magic UI NumberTicker, adapted with a locale option and reduced-motion support.
type Props = ComponentPropsWithoutRef<'span'> & { value: number; startValue?: number; delay?: number; decimalPlaces?: number; locale?: string }

export function NumberTicker({ value, startValue = 0, delay = 0, decimalPlaces = 0, locale = 'pt-BR', ...props }: Props) {
  const ref = useRef<HTMLSpanElement>(null)
  const reducedMotion = useReducedMotion()
  const motionValue = useMotionValue(startValue)
  const springValue = useSpring(motionValue, { damping: 60, stiffness: 100 })
  const format = useCallback((latest: number) => Intl.NumberFormat(locale, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }).format(Number(latest.toFixed(decimalPlaces))), [decimalPlaces, locale])
  useEffect(() => {
    if (reducedMotion) { motionValue.set(value); if (ref.current) ref.current.textContent = format(value); return }
    const timer = window.setTimeout(() => motionValue.set(value), delay * 1000)
    return () => window.clearTimeout(timer)
  }, [delay, format, motionValue, reducedMotion, value])
  useEffect(() => springValue.on('change', (latest) => { if (ref.current) ref.current.textContent = format(latest) }), [format, springValue])
  return <span ref={ref} data-component-source="magic-ui:number-ticker" {...props}>{format(startValue)}</span>
}
