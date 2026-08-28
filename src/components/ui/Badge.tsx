import { cn } from '../../lib/utils/formatters'

const toneByStatus: Record<string, string> = {
  'LI5 Implemented': 'green', 'LI4 Approved': 'blue', 'LI6 Rejected': 'red', Rejected: 'red', Validation: 'amber',
  Draft: 'gray', Submitted: 'purple', 'Under Analysis': 'cyan', Completed: 'green', Concluída: 'green', Validated: 'green',
  Open: 'blue', 'In Progress': 'cyan', Blocked: 'red', Cancelled: 'gray', Pending: 'amber', Issue: 'red', Registered: 'blue',
  Agendada: 'blue', Crítica: 'red', Alta: 'amber', Média: 'blue', Baixa: 'gray',
}

export function Badge({ children, tone, dot = false }: { children: string; tone?: string; dot?: boolean }) {
  const resolved = tone ?? toneByStatus[children] ?? 'gray'
  return <span className={cn('badge', `badge-${resolved}`)}>{dot && <i />}{children}</span>
}
