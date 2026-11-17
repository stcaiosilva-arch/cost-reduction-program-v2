import { CheckCircle2, Database } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { activeProviderName } from '../../repositories'
import { DataImportWizard } from './DataImportWizard'
import { HistoricalImportPanel } from './HistoricalImportPanel'
import { Button } from '../../components/ui/Button'

export default function DataImportPage() {
  const connected = activeProviderName === 'supabase'
  const shared = activeProviderName === 'lan'
  const [mode,setMode]=useState<'history'|'general'>('history')

  return <>
    <PageHeader
      eyebrow="Administração de dados"
      title="Importar dados"
      description="Envie uma planilha, confira as linhas e valide as inclusões e atualizações antes de gravar no programa."
    />

    <Card className={connected ? 'border-emerald-200' : 'border-sky-200'}>
      <div className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${connected ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}>
          {connected ? <CheckCircle2 size={20}/> : <Database size={20}/>}
        </span>
        <div>
          <span className={`text-[9px] font-bold uppercase ${connected ? 'text-emerald-700' : 'text-sky-700'}`}>Destino da importação</span>
          <strong className="mt-1 block text-sm text-slate-800">{shared ? 'Banco local compartilhado na rede LAN' : connected ? 'Supabase conectado' : 'Base local de testes'}</strong>
          <p className="mt-1 text-[10px] leading-5 text-slate-500">
            {shared ? 'A preparação histórica é compartilhada. Somente grupos homologados entram no catálogo, com origem preservada e backup antes da carga.' : connected
              ? 'A planilha será validada pelo banco e só será gravada depois da sua confirmação.'
              : 'Os dados importados ficam somente neste navegador e permanecem disponíveis até a limpeza manual.'}
          </p>
        </div>
        <Database className="ml-auto hidden text-slate-300 sm:block" size={24}/>
      </div>
    </Card>

    {shared&&<div className="mt-4 flex gap-2"><Button variant={mode==='history'?'primary':'secondary'} onClick={()=>setMode('history')}>Histórico de ideias</Button><Button variant={mode==='general'?'primary':'secondary'} onClick={()=>setMode('general')}>Importador geral</Button></div>}
    <div className="mt-5">{shared&&mode==='history' ? <HistoricalImportPanel/> : <DataImportWizard/>}</div>
  </>
}
