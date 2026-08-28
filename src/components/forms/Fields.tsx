import { Search } from 'lucide-react'
import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/utils/formatters'

export function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) { return <label className="field"><span>{label}{required && ' *'}</span>{children}</label> }
export function Input(props: InputHTMLAttributes<HTMLInputElement>) { return <input {...props} className={cn('input', props.className)} /> }
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...props} className={cn('input', props.className)} /> }
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...props} className={cn('input textarea', props.className)} /> }
export function SearchInput(props: InputHTMLAttributes<HTMLInputElement>) { return <div className="search-input"><Search size={17}/><input {...props}/></div> }
