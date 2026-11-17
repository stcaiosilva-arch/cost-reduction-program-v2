import { useState, type FormEvent } from 'react'
import { Copy, ExternalLink, Link2, Save } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/forms/Fields'

const links = [
  { title: 'Onboarding gerencial', description: 'Primeiro acesso de gestores pré-cadastrados.', path: '/onboardinggerencial' },
  { title: 'Onboarding de membros da equipe', description: 'Primeiro acesso de team members e participantes dos squads.', path: '/onboarding' },
] as const
const storageKey = 'crp-share-links-base-address'

function validBaseAddress(value: string) {
  try {
    const parsed = new URL(value.trim())
    if (['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password && !parsed.search && !parsed.hash) return parsed
  } catch { /* O endereço pode estar sendo editado. */ }
  return undefined
}

export function ShareLinksPage() {
  const [savedAddress, setSavedAddress] = useState(() => window.localStorage.getItem(storageKey) || window.location.origin)
  const [baseAddress, setBaseAddress] = useState(savedAddress)
  const draftUrl = validBaseAddress(baseAddress)
  const baseUrl = validBaseAddress(savedAddress)
  const base = baseUrl ? baseUrl.href.replace(/\/$/, '') : ''
  const localAddress = baseUrl && ['localhost', '127.0.0.1', '::1'].includes(baseUrl.hostname)
  const draftLocalAddress = draftUrl && ['localhost', '127.0.0.1', '::1'].includes(draftUrl.hostname)

  function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draftUrl) return
    const address = draftUrl.href.replace(/\/$/, '')
    window.localStorage.setItem(storageKey, address)
    setSavedAddress(address)
    setBaseAddress(address)
    toast.success('Endereço salvo neste navegador.')
  }

  async function copyLink(url: string) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url)
      else {
        const input = document.createElement('textarea')
        input.value = url
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        try {
          input.select()
          if (!document.execCommand('copy')) throw new Error('Cópia indisponível')
        } finally { input.remove() }
      }
      toast.success('Link copiado para compartilhar.')
    } catch {
      toast.error('Não foi possível copiar. Selecione o endereço e copie manualmente.')
    }
  }

  return <>
    <PageHeader eyebrow="Administração do Programa" title="Links para compartilhar" description="Acesse e copie os links de primeiro acesso para enviar ao Office."/>
    <Card className="mb-5">
      <CardHeader title="Endereço do aplicativo" subtitle="Os links abaixo usam este endereço como base."/>
      <form onSubmit={saveAddress} className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-[360px]"><Field label="Endereço base para compartilhar"><Input type="url" value={baseAddress} onChange={event => setBaseAddress(event.target.value)} placeholder="http://servidor:5173"/></Field></div>
        <Button type="submit" disabled={!draftUrl}><Save size={15}/>Salvar</Button>
      </form>
      {!draftUrl && <p role="alert" className="mt-2 text-sm text-red-600">Informe um endereço HTTP ou HTTPS válido.</p>}
      {draftUrl && draftUrl.href.replace(/\/$/, '') !== base && <p className="mt-2 text-sm text-slate-500">Salve o endereço para atualizar os links abaixo.</p>}
      {draftLocalAddress && <p className="mt-2 text-sm text-amber-700">Este endereço funciona apenas neste computador. Para compartilhar, informe o endereço do servidor na rede LAN.</p>}
    </Card>
    <div className="grid gap-4 lg:grid-cols-2">
      {links.map(({ title, description, path }) => {
        const url = base ? `${base}${path}` : ''
        return <Card key={path}>
          <CardHeader title={title} subtitle={description}/>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            <Link2 size={17} className="shrink-0 text-sky-700" aria-hidden="true"/>
            <span className="min-w-0 break-all">{url || path}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={!url || Boolean(localAddress)} onClick={() => void copyLink(url)}><Copy size={15}/>Copiar link</Button>
            <a className="btn btn-secondary btn-md" href={url || undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!url} onClick={event => { if (!url) event.preventDefault() }}><ExternalLink size={15}/>Abrir página</a>
          </div>
        </Card>
      })}
    </div>
  </>
}
