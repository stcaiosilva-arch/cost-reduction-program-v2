import { cacheSnapshot, clearAllLocalData, deleteLocalIdeaAttachment, getCachedSnapshot, getLocalIdeaAttachmentFile, getLocalIdeaAttachments, getLocalImportJobs, getLocalImportPayload, getLocalReportFile, getLocalReports, persistLocalImport, putLocalIdeaAttachment, putLocalReport } from '../lib/database/localDb'
import { buildSnapshotFromImport, mergeImportPayload, previewLocalImport } from '../lib/import/localImport'
import { INITIAL_IDEA_STATUS } from '../lib/ideaStatus'
import { mockSnapshot } from '../mocks/data'
import type { AppSnapshot, GeneratedReport, Idea, IdeaAttachment, IdeaAttachmentKind, IdeaDraft, IdeaEvidence, IdeaEvidenceChanges, ImportCommitRequest, ReportFilterRequest } from '../types/domain'
import type { DataRepository } from './contracts'
import { LocalPartVolumeRepository } from './part-volume.local'
import { applyParticipantSquads, listLocalParticipants } from './participants.local'
import { normalizeRole } from '../mocks/authMocks'

let memory: AppSnapshot = structuredClone(mockSnapshot)

export class MockDataRepository extends LocalPartVolumeRepository implements DataRepository {
  async markNotificationsRead(ids:string[],actorId:string){
    memory={...memory,notifications:memory.notifications.map(item=>ids.includes(item.id)?{...item,readBy:[...new Set([...(item.readBy??[]),actorId])]}:item)}
    await cacheSnapshot(memory)
  }
  async getSnapshot() {
    const cached = await getCachedSnapshot().catch(() => undefined)
    const generatedReports = await getLocalReports().catch(() => [])
    const snapshot=cached??memory
    memory = { ...snapshot, profiles:snapshot.profiles.map(p=>({...p,role:normalizeRole(p.role)})), squads:applyParticipantSquads(snapshot.squads,await listLocalParticipants()), generatedReports }
    await cacheSnapshot(memory).catch(() => undefined)
    return structuredClone(memory)
  }

  async createIdea(draft: IdeaDraft) {
    if (draft.mbiId && memory.ideas.some((idea) => idea.mbiId === draft.mbiId)) throw new Error('Este MBI já está vinculado a outra ideia.')
    const idea: Idea = {
      ...draft,
      id: `idea-${crypto.randomUUID()}`,
      comments: 0,
      attachments: 0,
      history: [{ id: crypto.randomUUID(), status: INITIAL_IDEA_STATUS, date: new Date().toISOString().slice(0, 10), author: draft.creator, note: 'Ideia criada no modo demonstração.' }],
    }
    memory = { ...memory, ideas: [idea, ...memory.ideas] }
    void cacheSnapshot(memory).catch(() => undefined)
    return structuredClone(idea)
  }

  async updateIdea(id: string, changes: Partial<Idea>) {
    const current = memory.ideas.find((idea) => idea.id === id)
    if (!current) throw new Error('Ideia não encontrada.')
    if (changes.mbiId && memory.ideas.some((idea) => idea.id !== id && idea.mbiId === changes.mbiId)) throw new Error('Este MBI já está vinculado a outra ideia.')
    const updated = { ...current, ...changes }
    memory = { ...memory, ideas: memory.ideas.map((idea) => idea.id === id ? updated : idea) }
    void cacheSnapshot(memory).catch(() => undefined)
    return structuredClone(updated)
  }

  async getIdeaEvidence(ideaId: string): Promise<IdeaEvidence> {
    const attachments = await getLocalIdeaAttachments(ideaId)
    const result: IdeaEvidence = {}
    for (const attachment of attachments.filter((item) => item.kind === 'before' || item.kind === 'after')) {
      const blob = await getLocalIdeaAttachmentFile(attachment.id)
      if (blob) result[attachment.kind as 'before' | 'after'] = { ...attachment, previewUrl: URL.createObjectURL(blob) }
    }
    return result
  }

  async saveIdeaEvidence(ideaId: string, changes: IdeaEvidenceChanges): Promise<IdeaEvidence> {
    const current = await getLocalIdeaAttachments(ideaId)
    for (const kind of ['before', 'after'] as IdeaAttachmentKind[]) {
      const change = changes[kind as 'before' | 'after']
      if (change === undefined) continue
      const existing = current.find((item) => item.kind === kind)
      if (change === null) {
        if (existing) await deleteLocalIdeaAttachment(existing.id)
        continue
      }
      const id = crypto.randomUUID()
      const attachment: IdeaAttachment = {
        id, ideaId, kind, fileName: change.name, storagePath: `demo/${ideaId}/${kind}/${id}-${change.name}`,
        mimeType: change.type, sizeBytes: change.size, createdAt: new Date().toISOString(),
      }
      await putLocalIdeaAttachment(attachment, change)
    }
    const evidence = await this.getIdeaEvidence(ideaId)
    const count = Number(Boolean(evidence.before)) + Number(Boolean(evidence.after))
    memory = { ...memory, ideas: memory.ideas.map((idea) => idea.id === ideaId ? { ...idea, attachments: count } : idea) }
    void cacheSnapshot(memory).catch(() => undefined)
    return evidence
  }

  async createGeneratedReport(input: { name: string; filters: ReportFilterRequest; generatedBy: string; generatedByName: string }) {
    const report: GeneratedReport = { id: crypto.randomUUID(), type: input.filters.type, name: input.name, filters: input.filters, status: 'generating', generatedBy: input.generatedBy, generatedByName: input.generatedByName, mimeType: 'application/pdf', createdAt: new Date().toISOString() }
    memory = { ...memory, generatedReports: [report, ...memory.generatedReports] }
    await putLocalReport(report)
    return structuredClone(report)
  }

  async completeGeneratedReport(id: string, fileName: string, file: Blob) {
    const current = memory.generatedReports.find((report) => report.id === id)
    if (!current) throw new Error('Relatório não encontrado.')
    const report: GeneratedReport = { ...current, status: 'completed', fileName, filePath: `demo/${id}/${fileName}`, sizeBytes: file.size, completedAt: new Date().toISOString(), error: undefined }
    memory = { ...memory, generatedReports: memory.generatedReports.map((item) => item.id === id ? report : item) }
    await putLocalReport(report, file)
    return structuredClone(report)
  }

  async failGeneratedReport(id: string, error: string) {
    const current = memory.generatedReports.find((report) => report.id === id)
    if (!current) throw new Error('Relatório não encontrado.')
    const report: GeneratedReport = { ...current, status: 'failed', error }
    memory = { ...memory, generatedReports: memory.generatedReports.map((item) => item.id === id ? report : item) }
    await putLocalReport(report)
    return structuredClone(report)
  }

  async downloadGeneratedReport(report: GeneratedReport) {
    const file = await getLocalReportFile(report.id)
    if (!file) throw new Error('Arquivo do relatório não está disponível.')
    return file
  }

  async previewImport(payload: ImportCommitRequest['payload']) {
    const stored = await getLocalImportPayload().catch(() => undefined)
    return previewLocalImport(memory, stored, payload)
  }

  async commitImport(request: ImportCommitRequest) {
    const stored = await getLocalImportPayload().catch(() => undefined)
    const preview = previewLocalImport(memory, stored, request.payload)
    if (preview.issues.some((issue) => issue.severity === 'error')) throw new Error(preview.issues[0].message)
    const payload = mergeImportPayload(stored, request.payload)
    const next = buildSnapshotFromImport(memory, payload)
    const now = new Date().toISOString()
    const job = {
      id:crypto.randomUUID(), fileName:request.fileName, fileHash:request.fileHash, status:'completed' as const,
      totalRows:preview.totalRows, insertedRows:Object.values(preview.inserts).reduce((sum,value)=>sum+value,0),
      updatedRows:Object.values(preview.updates).reduce((sum,value)=>sum+value,0), warningCount:request.warningCount??0,
      createdByName:'Production Control Admin', createdAt:now, completedAt:now,
    }
    await persistLocalImport(next, payload, job)
    memory = next
    return job
  }

  async listImportHistory() { return getLocalImportJobs() }

  async getResetPreview() {
    return { enabled:true, counts:{ ideas:memory.ideas.length, squads:memory.squads.length, members:memory.squads.reduce((sum,squad)=>sum+squad.members.length,0), users:memory.profiles.length, savings:memory.monthlySavings.length, mbi:memory.mbi.length, meetings:memory.meetings.length, actions:memory.actions.length, notifications:memory.notifications.length, reports:memory.generatedReports.length, imports:(await getLocalImportJobs().catch(()=>[])).length } }
  }

  async resetTestData(confirmation: string) {
    if (confirmation !== 'LIMPAR DADOS DE TESTE') throw new Error('Digite a frase de confirmação corretamente.')
    const preview = await this.getResetPreview()
    const blank: AppSnapshot = { profiles:[], squads:[], ideas:[], monthlySavings:[], meetings:[], actions:[], mbi:[], notifications:[], generatedReports:[] }
    await clearAllLocalData(blank)
    memory = blank
    return { deleted:preview.counts, removedFiles:0, storageWarnings:[] }
  }
}
