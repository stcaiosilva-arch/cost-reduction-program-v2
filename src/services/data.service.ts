import type { DataRepository } from '../repositories/contracts'
import type { AppSnapshot, DashboardSummary, GeneratedReport, Idea, IdeaDraft, IdeaEvidenceChanges, ImportCommitRequest, Profile, ProgramImportPayload, ReportFilterRequest } from '../types/domain'
import { generateReportPdf, reportLabels } from '../lib/pdf/reportGenerator'

export class DataService {
  constructor(private readonly repository: DataRepository) {}

  getSnapshot() { return this.repository.getSnapshot() }
  createIdea(draft: IdeaDraft) { return this.repository.createIdea(draft) }
  updateIdea(id: string, changes: Partial<Idea>) { return this.repository.updateIdea(id, changes) }
  getIdeaEvidence(ideaId: string) { return this.repository.getIdeaEvidence(ideaId) }
  saveIdeaEvidence(ideaId: string, changes: IdeaEvidenceChanges) { return this.repository.saveIdeaEvidence(ideaId, changes) }
  async listGeneratedReports() { return (await this.repository.getSnapshot()).generatedReports }
  async generateReport(data: AppSnapshot, filters: ReportFilterRequest, profile: Profile) {
    const date = new Date().toISOString().slice(0, 10)
    const pending = await this.repository.createGeneratedReport({ name: `${reportLabels[filters.type]} · ${date}`, filters, generatedBy: profile.id, generatedByName: profile.name })
    try {
      const pdf = generateReportPdf(data, filters)
      return await this.repository.completeGeneratedReport(pending.id, pdf.fileName, pdf.blob)
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Falha ao gerar o relatório.'
      await this.repository.failGeneratedReport(pending.id, message).catch(() => undefined)
      throw reason
    }
  }
  downloadGeneratedReport(report: GeneratedReport) { return this.repository.downloadGeneratedReport(report) }
  previewImport(payload: ProgramImportPayload) { return this.repository.previewImport(payload) }
  commitImport(request: ImportCommitRequest) { return this.repository.commitImport(request) }
  listImportHistory() { return this.repository.listImportHistory() }
  getResetPreview() { return this.repository.getResetPreview() }
  resetTestData(confirmation: string) { return this.repository.resetTestData(confirmation) }

  calculateDashboard(ideas: Idea[], annualTarget: number, openActions: number): DashboardSummary {
    const actual = ideas.reduce((sum, idea) => sum + idea.actualSaving, 0)
    const forecast = ideas.reduce((sum, idea) => sum + idea.forecastSaving, 0)
    return {
      target: annualTarget, forecast, actual, achievement: annualTarget ? actual / annualTarget * 100 : 0,
      gap: Math.max(annualTarget - actual, 0), totalIdeas: ideas.length,
      approved: ideas.filter((idea) => idea.status === 'LI4 Approved').length,
      implemented: ideas.filter((idea) => idea.status === 'LI5 Implemented').length,
      rejected: ideas.filter((idea) => idea.status === 'LI6 Rejected').length,
      pendingValidation: ideas.filter((idea) => idea.status === 'Validation').length,
      openActions,
    }
  }
}
