import { cn } from '../../lib/utils/formatters'

const toneByStatus: Record<string, string> = {
  'Brainstorm (LI1)': 'gray', 'Registrada (LI2)': 'purple', 'Com Saving Estimado (LI3)': 'cyan', 'Aprovadas (LI4)': 'blue', 'Implementadas (LI5)': 'green',
  'Rejeitadas (LI6)': 'red', Rejected: 'red', Validation: 'amber', Completed: 'green', Concluída: 'green', Validated: 'green',
  Open: 'blue', 'In Progress': 'cyan', Blocked: 'red', Cancelled: 'gray', Pending: 'amber', Issue: 'red', Registered: 'blue',
  Agendada: 'blue', Crítica: 'red', Alta: 'amber', Média: 'blue', Baixa: 'gray',
}

export function Badge({ children, tone, dot = false }: { children: string; tone?: string; dot?: boolean }) {
  const resolved = tone ?? toneByStatus[children] ?? 'gray'
  return <span className={cn('badge', `badge-${resolved}`)}>{dot && <i />}{children}</span>
}
