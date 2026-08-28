import type { AppSnapshot, GeneratedReport, Idea, IdeaDraft, ReportFilterRequest } from '../types/domain'

export interface DataRepository {
  getSnapshot(): Promise<AppSnapshot>
  createIdea(draft: IdeaDraft): Promise<Idea>
  updateIdea(id: string, changes: Partial<Idea>): Promise<Idea>
  createGeneratedReport(input: { name: string; filters: ReportFilterRequest; generatedBy: string; generatedByName: string }): Promise<GeneratedReport>
  completeGeneratedReport(id: string, fileName: string, file: Blob): Promise<GeneratedReport>
  failGeneratedReport(id: string, error: string): Promise<GeneratedReport>
  downloadGeneratedReport(report: GeneratedReport): Promise<Blob>
}
