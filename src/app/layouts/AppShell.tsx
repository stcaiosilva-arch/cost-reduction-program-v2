import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, Bell, Bot, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck,
  FileBarChart, Home, Lightbulb, LogOut, Menu, PiggyBank, Search, Settings,
  Plus, ShieldCheck, UploadCloud, Users, WalletCards, X, FlaskConical, Calculator, Package, UserRound, Link2,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useAuth } from '../providers/AuthProvider'
import { useAppData } from '../providers/DataProvider'
import { activeProviderName } from '../../repositories'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import { OfflineBanner } from '../../components/feedback/States'
import { hasPermission } from '../../lib/permissions'
import { Can } from '../../components/auth/RoleGuard'
import type { Profile } from '../../types/domain'

const navGroups = [
  { label: 'Programa', items: [
    { to: '/dashboard', label: 'Dashboard', icon: Home },
    { to: '/my-contribution', label: 'Minha contribuição', icon: UserRound },
    { to: '/ideas', label: 'Ideias', icon: Lightbulb },
    { to: '/package-studio', label: 'Package Studio', icon: Package },
    { to: '/ideas-lab', label: 'Ideias Lab · Teste', icon: FlaskConical },
    { to: '/squads', label: 'Squads', icon: Users },
    { to: '/mbi', label: 'MBI', icon: ClipboardCheck },
  ] },
  { label: 'Financeiro', items: [
    { to: '/mce', label: 'MCE', icon: BarChart3 },
    { to: '/savings', label: 'Savings', icon: PiggyBank },
    { to: '/part-volume', label: 'Part Volume Calculator', icon: Calculator },
  ] },
  { label: 'Governança', items: [
    { to: '/meetings', label: 'Reuniões', icon: Bot },
    { to: '/actions', label: 'Ações', icon: WalletCards },
    { to: '/reports', label: 'Relatórios', icon: FileBarChart },
    { to: '/data-import', label: 'Importar dados', icon: UploadCloud },
  ] },
]

type SearchResult = { key: string; label: string; detail: string; to: string; kind: string }
const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
const canShowPage = (to: string, role?: Profile['role'], active?: boolean) => (to !== '/my-contribution' || role === 'SQUAD_MEMBER')
  && (to !== '/data-import' || Boolean(role && hasPermission(role, 'canImportData')))
  && (to !== '/part-volume' || Boolean(active && role && hasPermission(role, 'partVolume.view')))

export function AppShell() {
  const { profile, signOut } = useAuth()
  const { data } = useAppData()
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnlineStatus()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [selectedResult, setSelectedResult] = useState(0)
  const searchInput = useRef<HTMLInputElement>(null)
  const searchTrigger = useRef<HTMLButtonElement>(null)
  const searchPanel = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('crp-sidebar-collapsed') === 'true')
  const unread = data?.notifications.filter((item) => !item.read).length ?? 0
  const firstName = profile?.name.split(' ')[0] ?? ''
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const results = useMemo(() => {
    const pages: SearchResult[] = navGroups.flatMap((group) => group.items.filter((item) => canShowPage(item.to, profile?.role, profile?.active)).map((item) => ({ key: item.to, label: item.label, detail: group.label, to: item.to, kind: 'Página' })))
    pages.push({ key: '/settings', label: 'Configurações', detail: 'Conta', to: '/settings', kind: 'Página' })
    if (profile?.role === 'ADMIN') pages.push({ key: '/users', label: 'Gerenciamento de Usuários', detail: 'Administração', to: '/users', kind: 'Página' }, { key: '/share-links', label: 'Links para compartilhar', detail: 'Administração', to: '/share-links', kind: 'Página' })
    const term = normalizeSearch(query.trim())
    if (!term) return pages.slice(0, 8)
    const records: SearchResult[] = [
      ...(data?.ideas ?? []).map((idea) => ({ key: `idea-${idea.id}`, label: idea.title, detail: `${idea.mbiId ?? 'MBI pendente'} · ${idea.owner}`, to: `/ideas/${encodeURIComponent(idea.id)}`, kind: 'Ideia' })),
      ...(data?.squads ?? []).map((squad) => ({ key: `squad-${squad.id}`, label: squad.name, detail: squad.leader, to: `/squads/${encodeURIComponent(squad.id)}`, kind: 'Squad' })),
      ...(data?.meetings ?? []).map((meeting) => ({ key: `meeting-${meeting.id}`, label: meeting.title, detail: `${meeting.date} · ${meeting.type}`, to: `/meetings/${encodeURIComponent(meeting.id)}`, kind: 'Reunião' })),
    ]
    return [...pages, ...records].filter((result) => normalizeSearch(`${result.label} ${result.detail} ${result.kind}`).includes(term)).slice(0, 12)
  }, [data, profile, query])

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [])
  useEffect(() => { if (searchOpen) searchInput.current?.focus() }, [searchOpen])
  const closeSearch = () => { setSearchOpen(false); setQuery(''); setSelectedResult(0); searchTrigger.current?.focus() }
  const openResult = (result: SearchResult) => { navigate(result.to); closeSearch() }

  const toggleSidebar = () => setCollapsed((current) => {
    localStorage.setItem('crp-sidebar-collapsed', String(!current))
    return !current
  })

  const renderSidebar = (mobile = false) => <aside className={`app-sidebar ${collapsed && !mobile ? 'collapsed' : ''} ${mobile ? 'mobile' : ''}`}>
    <div className="sidebar-brand">
      <img src="/crp-logo-blue.png" alt="Cost Reduction Program"/>
      <div><strong>Cost Reduction</strong><span>Production Control</span></div>
      {mobile
        ? <button className="sidebar-toggle" aria-label="Fechar navegação" onClick={() => setMobileOpen(false)}><X size={20}/></button>
        : <button className="sidebar-toggle" aria-label={collapsed ? 'Expandir navegação' : 'Recolher navegação'} onClick={toggleSidebar}>{collapsed ? <ChevronRight size={19}/> : <ChevronLeft size={19}/>}</button>}
    </div>
    <nav className="sidebar-nav" aria-label="Navegação principal">
      {navGroups.map((group) => <section key={group.label}>
        <span className="sidebar-section-label">{group.label}</span>
        {group.items.filter((item) => canShowPage(item.to, profile?.role, profile?.active)).map(({ to, label, icon: Icon }) => {
          const forceActive = (to === '/mce' && location.pathname.startsWith('/mce')) || (to === '/savings' && location.pathname.startsWith('/savings'))
          return <NavLink key={to} to={to} title={collapsed && !mobile ? label : undefined} onClick={() => mobile && setMobileOpen(false)} className={({ isActive }) => isActive || forceActive ? 'active' : ''}>
            <Icon size={19}/><span>{label}</span>
            {label === 'Ideias' && data?.ideas.length ? <b>{data.ideas.length}</b> : null}
          </NavLink>
        })}
      </section>)}
      <Can allowedRoles={['ADMIN']}><section><span className="sidebar-section-label">Administração do Programa</span><NavLink to="/users" onClick={()=>mobile&&setMobileOpen(false)} className={({isActive})=>isActive?'active':''}><ShieldCheck size={19}/><span>Gerenciamento de Usuários</span></NavLink><NavLink to="/share-links" onClick={()=>mobile&&setMobileOpen(false)} className={({isActive})=>isActive?'active':''}><Link2 size={19}/><span>Links para compartilhar</span></NavLink></section></Can>
    </nav>
    <div className="sidebar-account">
      <button className="sidebar-profile" title={collapsed && !mobile ? profile?.name : undefined} onClick={() => setProfileOpen((value) => !value)}>
        <span>{profile?.name.split(' ').slice(0, 2).map((word) => word[0]).join('')}</span>
        <div><strong>{profile?.name}</strong><small>{profile?.email}</small></div>
        <ChevronDown size={15}/>
      </button>
      <AnimatePresence>{profileOpen && <motion.div className="sidebar-profile-menu" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
        <button onClick={() => { navigate('/settings'); setProfileOpen(false); setMobileOpen(false) }}><Settings size={16}/>Configurações</button>
        <Can perform="canManageUsers"><button onClick={() => { navigate('/users'); setProfileOpen(false); setMobileOpen(false) }}><ShieldCheck size={16}/>Usuários e acessos</button></Can>
        <button className="danger" onClick={() => void signOut()}><LogOut size={16}/>Sair</button>
      </motion.div>}</AnimatePresence>
    </div>
  </aside>

  if (location.pathname === '/dashboard/immersive') return <Outlet/>

  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    {!online && <OfflineBanner/>}
    {renderSidebar()}
    <div className="app-workspace">
      <header className="topbar">
        <div className="topbar-greeting"><span>{greeting},</span><strong>{firstName}</strong></div>
        <button className="mobile-trigger" aria-label="Abrir navegação" onClick={() => setMobileOpen(true)}><Menu size={21}/></button>
        <button ref={searchTrigger} className="global-search" type="button" aria-label="Abrir busca global" onClick={() => setSearchOpen(true)}><Search size={17}/><span>Buscar páginas, ideias, squads e reuniões…</span><kbd>Ctrl K</kbd></button>
        <div className="top-actions">
          <Can perform="canCreateIdea"><button className="topbar-create" onClick={() => navigate('/ideas/new')}><Plus size={16}/>Nova ideia</button></Can>
          <span className={`online-indicator ${online ? 'online' : ''}`}><i/>{online ? 'Online' : 'Offline'}</span>
          <span className={`provider-pill ${activeProviderName}`}>{activeProviderName === 'lan' ? 'Servidor local' : activeProviderName === 'mock' ? 'Modo demo' : 'Supabase'}</span>
          <button className="icon-button" aria-label={`Notificações, ${unread} não lidas`} onClick={() => navigate('/notifications')}><Bell size={19}/>{unread > 0 && <i>{unread}</i>}</button>
          <button className="top-avatar" aria-label="Abrir navegação e perfil" onClick={() => setMobileOpen(true)}>{profile?.name.split(' ').slice(0, 2).map((word) => word[0]).join('')}</button>
        </div>
      </header>
      <main className="app-main"><Outlet/></main>
      <footer className="app-footer"><span>Cost Reduction Program V2</span><span>Hyundai Motor Brasil · Production Control · 2026</span></footer>
    </div>
    <AnimatePresence>{mobileOpen && <><motion.button className="mobile-overlay" aria-label="Fechar navegação" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)}/><motion.div className="mobile-sidebar-wrap" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}>{renderSidebar(true)}</motion.div></>}</AnimatePresence>
    {searchOpen && <div className="command-backdrop" onMouseDown={closeSearch}><div ref={searchPanel} className="command-panel" role="dialog" aria-modal="true" aria-label="Busca global" onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => {
      if (event.key === 'Escape') { event.preventDefault(); closeSearch() }
      if (event.key === 'Tab') {
        const elements = searchPanel.current?.querySelectorAll<HTMLElement>('input, button')
        if (elements?.length) {
          const first = elements[0], last = elements[elements.length - 1]
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
        }
      }
      if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); setSelectedResult((index) => Math.min(index + 1, results.length - 1)) }
      if (event.key === 'ArrowUp') { event.preventDefault(); setSelectedResult((index) => Math.max(index - 1, 0)) }
      if (event.key === 'Enter' && event.target === searchInput.current && results[selectedResult]) { event.preventDefault(); openResult(results[selectedResult]) }
    }}>
      <div className="command-input"><Search size={19}/><input ref={searchInput} aria-label="Buscar no aplicativo" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedResult(0) }} placeholder="Buscar página, ideia, MBI, responsável, squad…"/><button type="button" aria-label="Fechar busca" onClick={closeSearch}><X size={18}/></button></div>
      <div className="command-results">{results.length ? results.map((result, index) => <button key={result.key} type="button" className={index === selectedResult ? 'selected' : ''} onMouseEnter={() => setSelectedResult(index)} onClick={() => openResult(result)}><span className="command-kind">{result.kind}</span><span className="command-copy"><strong>{result.label}</strong><small>{result.detail}</small></span><ChevronRight size={16}/></button>) : <p>Nenhum resultado encontrado.</p>}</div>
      <div className="command-hint">↑ ↓ para navegar · Enter para abrir · Esc para fechar</div>
    </div></div>}
  </div>
}
