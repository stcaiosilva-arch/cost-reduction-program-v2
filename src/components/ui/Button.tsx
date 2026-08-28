import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils/formatters'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ className, variant = 'primary', size = 'md', ...props }, ref) {
  return <button ref={ref} className={cn('btn', `btn-${variant}`, `btn-${size}`, className)} {...props} />
})
