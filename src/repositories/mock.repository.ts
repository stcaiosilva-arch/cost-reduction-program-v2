import { cacheSnapshot, deleteLocalIdeaAttachment, getCachedSnapshot, getLocalIdeaAttachmentFile, getLocalIdeaAttachments, getLocalReportFile, getLocalReports, putLocalIdeaAttachment, putLocalReport } from '../lib/database/localDb'
import { mockSnapshot } from '../mocks/data'
import type { AppSnapshot, GeneratedReport, Idea, IdeaAttachment, IdeaAttachmentKind, IdeaDraft, IdeaEvidence, IdeaEvidenceChanges, ReportFilterRequest } from '../types/domain'
import type { DataRepository } from './contracts'

let memory: AppSnapshot = structuredClone(mockSnapshot)

export class MockDataRepository implements DataRepository {
  async getSnapshot() {
    const cached = await getCachedSnapshot().catch(() => undefined)
    const generatedReports = await getLocalReports().catch(() => [])
    memory = { ...(cached ?? memory), generatedReports }
    void cacheSnapshot(memory).catch(() => undefined)
    return structuredClone(memory)
  }

  async createIdea(draft: IdeaDraft) {
    if (draft.mbiId && memory.ideas.some((idea) => idea.mbiId === draft.mbiId)) throw new Error('Este MBI já está vinculado a outra ideia.')
    const idea: Idea = {
      ...draft,
      id: `idea-${crypto.randomUUID()}`,
      comments: 0,
      attachments: 0,
      history: [{ id: crypto.randomUUID(), status: 'Draft', date: new Date().toISOString().slice(0, 10), author: draft.creator, note: 'Ideia criada no modo demonstração.' }],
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

  private supabaseRequired(): never { throw new Error('Ative o provider Supabase para importar ou limpar dados.') }
  async previewImport() { return this.supabaseRequired() }
  async commitImport() { return this.supabaseRequired() }
  async listImportHistory() { return [] }
  async getResetPreview() { return { enabled: false, counts: {} } }
  async resetTestData() { return this.supabaseRequired() }
}
