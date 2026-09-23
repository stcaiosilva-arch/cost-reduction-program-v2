import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '../layouts/AppShell'
import { useAuth } from '../providers/AuthProvider'
import { LoadingState } from '../../components/feedback/States'

const Login=lazy(()=>import('../../features/auth/LoginPage'))
const Dashboard=lazy(()=>import('../../features/dashboard/DashboardPage'))
const Ideas=lazy(()=>import('../../features/ideas/IdeasPages').then((m)=>({default:m.IdeasPage})))
const IdeaDetail=lazy(()=>import('../../features/ideas/IdeasPages').then((m)=>({default:m.IdeaDetailPage})))
const IdeaForm=lazy(()=>import('../../features/ideas/IdeasPages').then((m)=>({default:m.IdeaFormPage})))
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
const NotFound=lazy(()=>import('../../features/admin/NotFoundPage'))

function Protected(){const{profile,loading}=useAuth();if(loading)return <LoadingState label="Recuperando sessão…"/>;return profile?<AppShell/>:<Navigate to="/login" replace/>}
const suspense=(element:React.ReactNode)=><Suspense fallback={<LoadingState/>}>{element}</Suspense>

export function AppRouter(){return <Routes><Route path="/login" element={suspense(<Login/>)}/><Route element={<Protected/>}><Route index element={<Navigate to="/dashboard" replace/>}/><Route path="dashboard" element={suspense(<Dashboard/>)}/><Route path="ideas" element={suspense(<Ideas/>)}/><Route path="ideas/new" element={suspense(<IdeaForm/>)}/><Route path="ideas/pipeline" element={<Navigate to="/ideas" replace/>}/><Route path="ideas/:ideaId" element={suspense(<IdeaDetail/>)}/><Route path="ideas/:ideaId/edit" element={suspense(<IdeaForm/>)}/><Route path="squads" element={suspense(<Squads/>)}/><Route path="squads/:squadId" element={suspense(<SquadDetail/>)}/><Route path="mbi" element={suspense(<Mbi/>)}/><Route path="mbi/pending" element={suspense(<Mbi/>)}/><Route path="mce" element={<Navigate to="/mce/forecast" replace/>}/><Route path="mce/forecast" element={suspense(<Mce/>)}/><Route path="mce/actual" element={suspense(<Mce/>)}/><Route path="mce/analysis" element={suspense(<Mce/>)}/><Route path="savings" element={<Navigate to="/savings/forecast" replace/>}/><Route path="savings/forecast" element={suspense(<Savings/>)}/><Route path="savings/actual" element={suspense(<Savings/>)}/><Route path="meetings" element={suspense(<Meetings/>)}/><Route path="meetings/new" element={suspense(<MeetingForm/>)}/><Route path="meetings/:meetingId" element={suspense(<MeetingDetail/>)}/><Route path="actions" element={suspense(<Actions/>)}/><Route path="reports" element={suspense(<Reports/>)}/><Route path="data-import" element={suspense(<DataImport/>)}/><Route path="notifications" element={suspense(<Notifications/>)}/><Route path="users" element={suspense(<Users/>)}/><Route path="users/:userId" element={suspense(<UserDetail/>)}/><Route path="settings" element={suspense(<Settings/>)}/></Route><Route path="*" element={suspense(<NotFound/>)}/></Routes>}
