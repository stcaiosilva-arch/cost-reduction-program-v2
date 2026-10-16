import { useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, Bell, Bot, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck,
  FileBarChart, Home, Lightbulb, LogOut, Menu, PiggyBank, Search, Settings,
  Plus, ShieldCheck, UploadCloud, Users, WalletCards, X, FlaskConical, Calculator, Package,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useAuth } from '../providers/AuthProvider'
import { useAppData } from '../providers/DataProvider'
import { activeProviderName } from '../../repositories'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import { OfflineBanner } from '../../components/feedback/States'
import { hasPermission } from '../../lib/permissions'

const navGroups = [
  { label: 'Programa', items: [
    { to: '/dashboard', label: 'Dashboard', icon: Home },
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

export function AppShell() {
  const { profile, signOut } = useAuth()
  const { data } = useAppData()
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnlineStatus()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('crp-sidebar-collapsed') === 'true')
  const unread = data?.notifications.filter((item) => !item.read).length ?? 0
  const firstName = profile?.name.split(' ')[0] ?? ''
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const matches = useMemo(() => query.length >= 2
    ? data?.ideas.filter((idea) => `${idea.mbiId ?? ''} ${idea.title} ${idea.owner}`.toLowerCase().includes(query.toLowerCase())).slice(0, 5) ?? []
    : [], [query, data])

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
        {group.items.filter((item) => (item.to !== '/data-import' || Boolean(profile && hasPermission(profile.role, 'canImportData'))) && (item.to !== '/part-volume' || Boolean(profile?.active && hasPermission(profile.role, 'partVolume.view')))).map(({ to, label, icon: Icon }) => {
          const forceActive = (to === '/mce' && location.pathname.startsWith('/mce')) || (to === '/savings' && location.pathname.startsWith('/savings'))
          return <NavLink key={to} to={to} title={collapsed && !mobile ? label : undefined} onClick={() => mobile && setMobileOpen(false)} className={({ isActive }) => isActive || forceActive ? 'active' : ''}>
            <Icon size={19}/><span>{label}</span>
            {label === 'Ideias' && data?.ideas.length ? <b>{data.ideas.length}</b> : null}
          </NavLink>
        })}
      </section>)}
    </nav>
    <div className="sidebar-account">
      <button className="sidebar-profile" title={collapsed && !mobile ? profile?.name : undefined} onClick={() => setProfileOpen((value) => !value)}>
        <span>{profile?.name.split(' ').slice(0, 2).map((word) => word[0]).join('')}</span>
        <div><strong>{profile?.name}</strong><small>{profile?.email}</small></div>
        <ChevronDown size={15}/>
      </button>
      <AnimatePresence>{profileOpen && <motion.div className="sidebar-profile-menu" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
        <button onClick={() => { navigate('/settings'); setProfileOpen(false); setMobileOpen(false) }}><Settings size={16}/>Configurações</button>
        <button onClick={() => { navigate('/users'); setProfileOpen(false); setMobileOpen(false) }}><ShieldCheck size={16}/>Usuários e acessos</button>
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
        <div className="global-search"><Search size={17}/><input aria-label="Busca global" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar ideia, MBI ou responsável…"/>
          {matches.length > 0 && <div className="search-results">{matches.map((idea) => <button key={idea.id} onClick={() => { navigate(`/ideas/${idea.id}`); setQuery('') }}><span>{idea.mbiId ?? 'MBI pendente'}</span><strong>{idea.title}</strong><small>{idea.owner}</small></button>)}</div>}
        </div>
        <div className="top-actions">
          <button className="topbar-create" onClick={() => navigate('/ideas/new')}><Plus size={16}/>Nova ideia</button>
          <span className={`online-indicator ${online ? 'online' : ''}`}><i/>{online ? 'Online' : 'Offline'}</span>
          <span className={`provider-pill ${activeProviderName}`}>{activeProviderName === 'mock' ? 'Modo demo' : 'Supabase'}</span>
          <button className="icon-button" aria-label="Notificações" onClick={() => navigate('/notifications')}><Bell size={19}/>{unread > 0 && <i>{unread}</i>}</button>
          <button className="top-avatar" aria-label="Abrir navegação e perfil" onClick={() => setMobileOpen(true)}>{profile?.name.split(' ').slice(0, 2).map((word) => word[0]).join('')}</button>
        </div>
      </header>
      <main className="app-main"><Outlet/></main>
      <footer className="app-footer"><span>Cost Reduction Program V2</span><span>Hyundai Motor Brasil · Production Control · 2026</span></footer>
    </div>
    <AnimatePresence>{mobileOpen && <><motion.button className="mobile-overlay" aria-label="Fechar navegação" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)}/><motion.div className="mobile-sidebar-wrap" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}>{renderSidebar(true)}</motion.div></>}</AnimatePresence>
  </div>
}
