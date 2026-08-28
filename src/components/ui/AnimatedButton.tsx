import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '../../lib/utils/formatters'

export const AnimatedButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function AnimatedButton(
  { children, className, ...props },
  ref,
) {
  return (
    <button ref={ref} className={cn('animated-button', className)} {...props}>
      <ArrowRight className="animated-button-arrow arr-1" aria-hidden="true" />
      <span className="animated-button-circle" aria-hidden="true" />
      <span className="animated-button-text">{children}</span>
      <ArrowRight className="animated-button-arrow arr-2" aria-hidden="true" />
    </button>
  )
})
