import { AlertTriangle, CloudOff, Inbox, LoaderCircle, RefreshCw } from 'lucide-react'
import { Button } from '../ui/Button'

export function LoadingState({ label = 'Carregando informações…' }: { label?: string }) {
  return <div className="state-panel"><LoaderCircle className="animate-spin" size={28} /><p>{label}</p></div>
}
export function EmptyState({ title = 'Nenhum resultado', description = 'Ajuste os filtros ou crie um novo registro.' }: { title?: string; description?: string }) {
  return <div className="state-panel"><Inbox size={30} /><strong>{title}</strong><p>{description}</p></div>
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="state-panel text-red-700"><AlertTriangle size={30} /><strong>Não foi possível carregar</strong><p>{message}</p>{retry && <Button variant="secondary" onClick={retry}><RefreshCw size={16}/>Tentar novamente</Button>}</div>
}
export function OfflineBanner() { return <div className="offline-banner"><CloudOff size={15}/>Modo offline: exibindo os últimos dados armazenados.</div> }
