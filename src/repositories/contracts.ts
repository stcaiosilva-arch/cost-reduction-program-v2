import type { AppSnapshot, GeneratedReport, Idea, IdeaDraft, IdeaEvidence, IdeaEvidenceChanges, ImportCommitRequest, ImportJob, ImportPreview, ProgramImportPayload, ReportFilterRequest, ResetPreview, ResetResult } from '../types/domain'

import type { PartVolumeCatalog, PartVolumeData, PartVolumeImportJob, PartVolumeImportPayload, PartVolumeMappingRule, PartVolumePart } from '../types/part-volume'

export interface PartVolumeRepository {
  getPartVolumeCatalog(): Promise<PartVolumeCatalog>
  searchPartVolumeParts(query: string): Promise<PartVolumePart[]>
  getPartVolumeData(partId: string, year: number): Promise<PartVolumeData>
  importPartVolume(payload: PartVolumeImportPayload): Promise<PartVolumeImportJob>
  previewPartVolumeImport(payload: PartVolumeImportPayload): Promise<{inserts:number;updates:number}>
  savePartVolumeMapping(rule: PartVolumeMappingRule): Promise<void>
}

export interface DataRepository extends PartVolumeRepository {
  getSnapshot(): Promise<AppSnapshot>
  markNotificationsRead(ids: string[], actorId: string): Promise<void>
  createIdea(draft: IdeaDraft): Promise<Idea>
  updateIdea(id: string, changes: Partial<Idea>): Promise<Idea>
  getIdeaEvidence(ideaId: string): Promise<IdeaEvidence>
  saveIdeaEvidence(ideaId: string, changes: IdeaEvidenceChanges): Promise<IdeaEvidence>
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
