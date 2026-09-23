import { CheckCircle2, Database, ServerOff } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { activeProviderName } from '../../repositories'
import { DataImportWizard } from './DataImportWizard'

export default function DataImportPage() {
  const connected = activeProviderName === 'supabase'

  return <>
    <PageHeader
      eyebrow="Administração de dados"
      title="Importar dados"
      description="Envie uma planilha, confira as linhas e valide as inclusões e atualizações antes de gravar no programa."
    />

    <Card className={connected ? 'border-emerald-200' : 'border-amber-200'}>
      <div className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${connected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {connected ? <CheckCircle2 size={20}/> : <ServerOff size={20}/>} 
        </span>
        <div>
          <span className={`text-[9px] font-bold uppercase ${connected ? 'text-emerald-700' : 'text-amber-700'}`}>Destino da importação</span>
          <strong className="mt-1 block text-sm text-slate-800">{connected ? 'Supabase conectado' : 'Modo demonstração — banco não conectado'}</strong>
          <p className="mt-1 text-[10px] leading-5 text-slate-500">
            {connected
              ? 'A planilha será validada pelo banco e só será gravada depois da sua confirmação.'
              : 'Este build foi iniciado sem as credenciais públicas do Supabase. Configure o provider e gere um novo build para liberar o envio.'}
          </p>
        </div>
        <Database className="ml-auto hidden text-slate-300 sm:block" size={24}/>
      </div>
    </Card>

    <div className="mt-5"><DataImportWizard/></div>
  </>
}
