import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '../layouts/AppShell'
import { useAuth } from '../providers/AuthProvider'
import { LoadingState } from '../../components/feedback/States'
import { hasPermission } from '../../lib/permissions'
import { ProtectedRoute } from '../../components/auth/RoleGuard'

const Onboarding=lazy(()=>import('../../features/auth/OnboardingPage'))
const Login=lazy(()=>import('../../features/auth/LoginPage'))
const Dashboard=lazy(()=>import('../../features/dashboard/DashboardPage'))
const ImmersiveDashboard=lazy(()=>import('../../features/dashboard/immersive/ImmersiveDashboardPage'))
const Ideas=lazy(()=>import('../../features/ideas/IdeasPages').then((m)=>({default:m.IdeasPage})))
const MyContribution=lazy(()=>import('../../features/member/MyContributionPage'))
const IdeaDetail=lazy(()=>import('../../features/ideas/IdeaDetailPage').then((m)=>({default:m.IdeaDetailPage})))
const IdeaForm=lazy(()=>import('../../features/ideas/IdeaFormPage').then((m)=>({default:m.IdeaFormPage})))
const IdeasLab=lazy(()=>import('../../features/ideas-lab/IdeasLabPage'))
const Squads=lazy(()=>import('../../features/squads/SquadPages').then((m)=>({default:m.SquadsPage})))
const SquadDetail=lazy(()=>import('../../features/squads/SquadPages').then((m)=>({default:m.SquadDetailPage})))
const Mbi=lazy(()=>import('../../features/mbi/MbiPage'))
const Mce=lazy(()=>import('../../features/financial/FinancialPages').then((m)=>({default:m.McePage})))
const Savings=lazy(()=>import('../../features/financial/FinancialPages').then((m)=>({default:m.SavingsPage})))
const Meetings=lazy(()=>import('../../features/meetings/MeetingPages').then((m)=>({default:m.MeetingsPage})))
const MeetingDetail=lazy(()=>import('../../features/meetings/MeetingPages').then((m)=>({default:m.MeetingDetailPage})))
const MeetingForm=lazy(()=>import('../../features/meetings/MeetingPages').then((m)=>({default:m.MeetingFormPage})))
const Actions=lazy(()=>import('../../features/actions/ActionsPage'))
const Reports=lazy(()=>import('../../features/reports/ReportsPage'))
const Notifications=lazy(()=>import('../../features/admin/AdminPages').then((m)=>({default:m.NotificationsPage})))
const Users=lazy(()=>import('../../features/admin/AdminPages').then((m)=>({default:m.UsersPage})))
const UserDetail=lazy(()=>import('../../features/admin/AdminPages').then((m)=>({default:m.UserDetailPage})))
const Settings=lazy(()=>import('../../features/admin/AdminPages').then((m)=>({default:m.SettingsPage})))
const DataImport=lazy(()=>import('../../features/admin/DataImportPage'))
const ShareLinks=lazy(()=>import('../../features/admin/ShareLinksPage').then((m)=>({default:m.ShareLinksPage})))
const PackageStudio=lazy(()=>import('../../features/package-studio/PackageStudioPage'))
const PartVolume=lazy(()=>import('../../features/part-volume'))
function PartVolumeAccess(){const{profile}=useAuth();return profile?.active&&hasPermission(profile.role,'partVolume.view')?suspense(<PartVolume/>):<div role="alert">Seu perfil não tem acesso ao Part Volume Calculator.</div>}
const NotFound=lazy(()=>import('../../features/admin/NotFoundPage'))

function PendingSquad(){const{profile,signOut}=useAuth();return <main className="onboarding-pending"><img src="/crp-logo-white.png" alt="Cost Reduction Program"/><h1>Seu cadastro está pronto, {profile?.name}!</h1><p>Seu acesso aguarda o vínculo com um Squad. Procure o administrador do programa para concluir essa associação.</p><button type="button" onClick={()=>void signOut()}>Sair</button></main>}
function Protected(){const{profile,loading}=useAuth();if(loading)return <LoadingState label="Recuperando sessão…"/>;if(profile?.role==='SQUAD_MEMBER'&&!profile.squadId)return <PendingSquad/>;return profile?<AppShell/>:<Navigate to="/login" replace/>}
const suspense=(element:React.ReactNode)=><Suspense fallback={<LoadingState/>}>{element}</Suspense>

export function AppRouter(){return <Routes><Route path="/onboarding" element={suspense(<Onboarding/>)}/><Route path="/onboardinggerencial" element={suspense(<Onboarding manager/>)}/><Route path="/login" element={suspense(<Login/>)}/><Route element={<Protected/>}><Route index element={<Navigate to="/dashboard" replace/>}/><Route path="dashboard" element={suspense(<Dashboard/>)}/><Route path="dashboard/immersive" element={suspense(<ImmersiveDashboard/>)}/><Route path="my-contribution" element={<ProtectedRoute allowedRoles={["SQUAD_MEMBER"]}>{suspense(<MyContribution/>)}</ProtectedRoute>}/><Route path="ideas" element={suspense(<Ideas/>)}/><Route path="ideas-lab" element={suspense(<IdeasLab/>)}/><Route path="ideas/new" element={<ProtectedRoute allowedRoles={['ADMIN','SQUAD_MEMBER']}>{suspense(<IdeaForm/>)}</ProtectedRoute>}/><Route path="ideas/pipeline" element={<Navigate to="/ideas" replace/>}/><Route path="ideas/:ideaId" element={suspense(<IdeaDetail/>)}/><Route path="ideas/:ideaId/edit" element={<ProtectedRoute allowedRoles={['ADMIN','SQUAD_MEMBER']}>{suspense(<IdeaForm/>)}</ProtectedRoute>}/><Route path="squads" element={suspense(<Squads/>)}/><Route path="squads/:squadId" element={suspense(<SquadDetail/>)}/><Route path="mbi" element={suspense(<Mbi/>)}/><Route path="mbi/pending" element={suspense(<Mbi/>)}/><Route path="mce" element={<Navigate to="/mce/forecast" replace/>}/><Route path="mce/forecast" element={suspense(<Mce/>)}/><Route path="mce/actual" element={suspense(<Mce/>)}/><Route path="mce/analysis" element={suspense(<Mce/>)}/><Route path="savings" element={<Navigate to="/savings/forecast" replace/>}/><Route path="savings/forecast" element={suspense(<Savings/>)}/><Route path="savings/actual" element={suspense(<Savings/>)}/><Route path="meetings" element={suspense(<Meetings/>)}/><Route path="meetings/new" element={<ProtectedRoute allowedRoles={['ADMIN','SQUAD_MEMBER']}>{suspense(<MeetingForm/>)}</ProtectedRoute>}/><Route path="meetings/:meetingId" element={suspense(<MeetingDetail/>)}/><Route path="actions" element={suspense(<Actions/>)}/><Route path="reports" element={suspense(<Reports/>)}/><Route path="part-volume" element={<PartVolumeAccess/>}/><Route path="package-studio" element={suspense(<PackageStudio/>)}/><Route path="data-import" element={<ProtectedRoute allowedRoles={['ADMIN']}>{suspense(<DataImport/>)}</ProtectedRoute>}/><Route path="share-links" element={<ProtectedRoute allowedRoles={['ADMIN']}>{suspense(<ShareLinks/>)}</ProtectedRoute>}/><Route path="notifications" element={suspense(<Notifications/>)}/><Route path="users" element={<ProtectedRoute allowedRoles={['ADMIN']}>{suspense(<Users/>)}</ProtectedRoute>}/><Route path="users/:userId" element={<ProtectedRoute allowedRoles={['ADMIN']}>{suspense(<UserDetail/>)}</ProtectedRoute>}/><Route path="settings" element={suspense(<Settings/>)}/></Route><Route path="*" element={suspense(<NotFound/>)}/></Routes>}
