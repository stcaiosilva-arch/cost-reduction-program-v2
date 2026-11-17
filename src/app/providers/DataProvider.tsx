/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import { dataService } from '../../services'
import type { AppSnapshot, GeneratedReport, Idea, IdeaDraft, IdeaEvidence, IdeaEvidenceChanges, ImportCommitRequest, ImportJob, ImportPreview, Meeting, ProgramAction, ProgramImportPayload, ReportFilterRequest, ResetPreview, ResetResult } from '../../types/domain'
import { useAuth } from './AuthProvider'
import { isLanShared } from '../../lib/dataMode'
import { lanRequest } from '../../services/lanTransport'
import { scopeSnapshot } from '../../lib/permissions/scope'

interface DataContextValue {
  data: AppSnapshot | null
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  markNotificationsRead: (ids:string[]) => Promise<void>
  createIdea: (draft: IdeaDraft) => Promise<Idea>
  updateIdea: (id: string, changes: Partial<Idea>) => Promise<Idea>
  getIdeaEvidence: (ideaId: string) => Promise<IdeaEvidence>
  saveIdeaEvidence: (ideaId: string, changes: IdeaEvidenceChanges) => Promise<IdeaEvidence>
  addMeeting: (meeting: Meeting) => Promise<void>
  updateAction: (id: string, changes: Partial<ProgramAction>) => void
  generateReport: (filters: ReportFilterRequest) => Promise<GeneratedReport>
  downloadReport: (report: GeneratedReport) => Promise<Blob>
  previewImport: (payload: ProgramImportPayload) => Promise<ImportPreview>
  commitImport: (request: ImportCommitRequest) => Promise<ImportJob>
  listImportHistory: () => Promise<ImportJob[]>
  getResetPreview: () => Promise<ResetPreview>
  resetTestData: (confirmation: string) => Promise<ResetResult>
}

const DataContext = createContext<DataContextValue | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const [data, setData] = useState<AppSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true); setError(null)
    try { setData(await dataService.getSnapshot()) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Falha ao carregar dados.') }
    finally { setLoading(false) }
  }, [])

  const markNotificationsRead=useCallback(async(ids:string[])=>{
    if(!profile||!ids.length)return
    await dataService.markNotificationsRead(ids,profile.id)
    setData(current=>current?{...current,notifications:current.notifications.map(item=>ids.includes(item.id)?{...item,read:true,readBy:[...new Set([...(item.readBy??[]),profile.id])]}:item)}:current)
  },[profile])

  useEffect(() => { if(profile&&(profile.role!=='SQUAD_MEMBER'||profile.squadId))void reload();else {setData(null);setLoading(false)} }, [reload,profile])
  useEffect(() => {
    if(!isLanShared||!profile||(profile.role==='SQUAD_MEMBER'&&!profile.squadId))return
    let disposed=false, running=false, dirty=false
    const refresh=async()=>{
      if(running){dirty=true;return}
      running=true
      try{
        do {
          dirty=false
          const next=await dataService.getSnapshot()
          if(!disposed){setError(null);setData(current=>current?{...next,ideas:next.ideas.map(idea=>{const old=current.ideas.find(i=>i.id===idea.id);return old&&JSON.stringify(old)===JSON.stringify(idea)?old:idea})}:next)}
        }while(dirty&&!disposed)
      }catch(reason){if(!disposed)setError(reason instanceof Error?reason.message:'Falha ao sincronizar banco LAN.')}
      finally{running=false}
    }
    const stream=new EventSource('/api/local-db/events')
    stream.onmessage=()=>{void refresh();window.dispatchEvent(new Event('lan-db-updated'))}
    stream.onerror=()=>{if(!disposed)setError('Conexao com o servidor LAN interrompida. Tentando reconectar...')}
    return()=>{disposed=true;stream.close()}
  },[profile])
  useEffect(() => {
    const refresh=()=>{void dataService.getSnapshot().then(setData).catch(reason=>setError(reason instanceof Error?reason.message:'Falha ao atualizar os resultados MCE.'))}
    window.addEventListener('mce-updated',refresh)
    window.addEventListener('participants-updated',refresh)
    return()=>{window.removeEventListener('mce-updated',refresh);window.removeEventListener('participants-updated',refresh)}
  },[])

  const createIdea = useCallback(async (draft: IdeaDraft) => {
    const idea = await dataService.createIdea(draft)
    setData((current) => current ? { ...current, ideas: [idea, ...current.ideas.filter(item=>item.id!==idea.id)] } : current)
    toast.success('Ideia criada com sucesso.')
    return idea
  }, [])

  const updateIdea = useCallback(async (id: string, changes: Partial<Idea>) => {
    const idea = await dataService.updateIdea(id, changes)
    setData((current) => current ? { ...current, ideas: current.ideas.map((item) => item.id === id ? idea : item) } : current)
    toast.success('Ideia atualizada.')
    return idea
  }, [])

  const getIdeaEvidence = useCallback((ideaId: string) => dataService.getIdeaEvidence(ideaId), [])

  const saveIdeaEvidence = useCallback(async (ideaId: string, changes: IdeaEvidenceChanges) => {
    const evidence = await dataService.saveIdeaEvidence(ideaId, changes)
    const count = Number(Boolean(evidence.before)) + Number(Boolean(evidence.after))
    setData((current) => current ? { ...current, ideas: current.ideas.map((item) => item.id === ideaId ? { ...item, attachments: count } : item) } : current)
    return evidence
  }, [])

  const addMeeting = useCallback(async (meeting: Meeting) => {
    if(isLanShared){await lanRequest('', 'POST',{collection:'meetings',record:meeting});await reload();toast.success('Reuniao salva no servidor.');return}
    setData((current) => current ? { ...current, meetings: [meeting, ...current.meetings] } : current)
    toast.success('Reunião registrada na agenda.')
  }, [reload])

  const updateAction = useCallback((id: string, changes: Partial<ProgramAction>) => {
    if(isLanShared){void lanRequest('', 'PUT',{collection:'actions',id,changes}).then(()=>toast.success('Acao salva no servidor.')).catch(reason=>toast.error(reason instanceof Error?reason.message:'Falha ao salvar acao.'));return}
    setData((current) => current ? { ...current, actions: current.actions.map((action) => action.id === id ? { ...action, ...changes } : action) } : current)
    toast.success('Ação atualizada.')
  }, [])

  const generateReport = useCallback(async (filters: ReportFilterRequest) => {
    if (!data || !profile) throw new Error('Dados ou usuário indisponíveis.')
    try {
      const report = await dataService.generateReport(scopeSnapshot(data, profile), filters, profile)
      setData((current) => current ? { ...current, generatedReports: [report, ...current.generatedReports.filter((item) => item.id !== report.id)] } : current)
      toast.success('Relatório gerado e arquivado.')
      return report
    } catch (reason) {
      await reload()
      throw reason
    }
  }, [data, profile, reload])

  const downloadReport = useCallback((report: GeneratedReport) => dataService.downloadGeneratedReport(report), [])
  const previewImport = useCallback((payload: ProgramImportPayload) => dataService.previewImport(payload), [])
  const listImportHistory = useCallback(() => dataService.listImportHistory(), [])
  const getResetPreview = useCallback(() => dataService.getResetPreview(), [])
  const commitImport = useCallback(async (request: ImportCommitRequest) => {
    const job = await dataService.commitImport(request)
    await reload()
    toast.success(`${job.totalRows} linhas importadas com sucesso.`)
    return job
  }, [reload])
  const resetTestData = useCallback(async (confirmation: string) => {
    const result = await dataService.resetTestData(confirmation)
    await reload()
    toast.success(isLanShared?'Banco compartilhado restaurado aos exemplos iniciais.':'Dados de teste removidos.')
    return result
  }, [reload])

  const scopedData=useMemo(()=>data&&profile?scopeSnapshot(data,profile):null,[data,profile])
  const value = useMemo(() => ({ data:scopedData, loading, error, reload, markNotificationsRead, createIdea, updateIdea, getIdeaEvidence, saveIdeaEvidence, addMeeting, updateAction, generateReport, downloadReport, previewImport, commitImport, listImportHistory, getResetPreview, resetTestData }), [scopedData, loading, error, reload, markNotificationsRead, createIdea, updateIdea, getIdeaEvidence, saveIdeaEvidence, addMeeting, updateAction, generateReport, downloadReport, previewImport, commitImport, listImportHistory, getResetPreview, resetTestData])
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useAppData() {
  const context = useContext(DataContext)
  if (!context) throw new Error('useAppData deve ser usado dentro de DataProvider.')
  return context
}
