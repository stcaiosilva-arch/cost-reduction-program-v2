/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import { dataService } from '../../services'
import type { AppSnapshot, GeneratedReport, Idea, IdeaDraft, IdeaEvidence, IdeaEvidenceChanges, ImportCommitRequest, ImportJob, ImportPreview, Meeting, ProgramAction, ProgramImportPayload, ReportFilterRequest, ResetPreview, ResetResult } from '../../types/domain'
import { useAuth } from './AuthProvider'

interface DataContextValue {
  data: AppSnapshot | null
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  createIdea: (draft: IdeaDraft) => Promise<Idea>
  updateIdea: (id: string, changes: Partial<Idea>) => Promise<Idea>
  getIdeaEvidence: (ideaId: string) => Promise<IdeaEvidence>
  saveIdeaEvidence: (ideaId: string, changes: IdeaEvidenceChanges) => Promise<IdeaEvidence>
  addMeeting: (meeting: Meeting) => void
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

  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    const refresh=()=>{void dataService.getSnapshot().then(setData).catch(reason=>setError(reason instanceof Error?reason.message:'Falha ao atualizar os resultados MCE.'))}
    window.addEventListener('mce-updated',refresh)
    window.addEventListener('participants-updated',refresh)
    return()=>{window.removeEventListener('mce-updated',refresh);window.removeEventListener('participants-updated',refresh)}
  },[])

  const createIdea = useCallback(async (draft: IdeaDraft) => {
    const idea = await dataService.createIdea(draft)
    setData((current) => current ? { ...current, ideas: [idea, ...current.ideas] } : current)
    toast.success('Ideia criada com sucesso.')
    return idea
  }, [])

  const updateIdea = useCallback(async (id: string, changes: Partial<Idea>) => {
    const idea = await dataService.updateIdea(id, changes)
    setData((current) => current ? { ...current, ideas: current.ideas.map((item) => item.id === id ? { ...idea, attachments: item.attachments, comments: item.comments, history: item.history } : item) } : current)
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

  const addMeeting = useCallback((meeting: Meeting) => {
    setData((current) => current ? { ...current, meetings: [meeting, ...current.meetings] } : current)
    toast.success('Reunião registrada na agenda.')
  }, [])

  const updateAction = useCallback((id: string, changes: Partial<ProgramAction>) => {
    setData((current) => current ? { ...current, actions: current.actions.map((action) => action.id === id ? { ...action, ...changes } : action) } : current)
    toast.success('Ação atualizada.')
  }, [])

  const generateReport = useCallback(async (filters: ReportFilterRequest) => {
    if (!data || !profile) throw new Error('Dados ou usuário indisponíveis.')
    try {
      const report = await dataService.generateReport(data, filters, profile)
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
    toast.success('Dados de teste removidos.')
    return result
  }, [reload])

  const value = useMemo(() => ({ data, loading, error, reload, createIdea, updateIdea, getIdeaEvidence, saveIdeaEvidence, addMeeting, updateAction, generateReport, downloadReport, previewImport, commitImport, listImportHistory, getResetPreview, resetTestData }), [data, loading, error, reload, createIdea, updateIdea, getIdeaEvidence, saveIdeaEvidence, addMeeting, updateAction, generateReport, downloadReport, previewImport, commitImport, listImportHistory, getResetPreview, resetTestData])
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useAppData() {
  const context = useContext(DataContext)
  if (!context) throw new Error('useAppData deve ser usado dentro de DataProvider.')
  return context
}
