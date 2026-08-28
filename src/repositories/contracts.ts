import type { AppSnapshot, GeneratedReport, Idea, IdeaDraft, ImportCommitRequest, ImportJob, ImportPreview, ProgramImportPayload, ReportFilterRequest, ResetPreview, ResetResult } from '../types/domain'

export interface DataRepository {
  getSnapshot(): Promise<AppSnapshot>
  createIdea(draft: IdeaDraft): Promise<Idea>
  updateIdea(id: string, changes: Partial<Idea>): Promise<Idea>
  createGeneratedReport(input: { name: string; filters: ReportFilterRequest; generatedBy: string; generatedByName: string }): Promise<GeneratedReport>
  completeGeneratedReport(id: string, fileName: string, file: Blob): Promise<GeneratedReport>
  failGeneratedReport(id: string, error: string): Promise<GeneratedReport>
  downloadGeneratedReport(report: GeneratedReport): Promise<Blob>
  previewImport(payload: ProgramImportPayload): Promise<ImportPreview>
  commitImport(request: ImportCommitRequest): Promise<ImportJob>
  listImportHistory(): Promise<ImportJob[]>
  getResetPreview(): Promise<ResetPreview>
  resetTestData(confirmation: string): Promise<ResetResult>
}
