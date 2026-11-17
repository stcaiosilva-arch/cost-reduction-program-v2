import type { DataRepository } from '../repositories/contracts'
import type { AppSnapshot, DashboardSummary, GeneratedReport, Idea, IdeaDraft, IdeaEvidenceChanges, ImportCommitRequest, Profile, ProgramImportPayload, ReportFilterRequest } from '../types/domain'
import { generateReportPdf, reportLabels } from '../lib/pdf/reportGenerator'
import { APPROVED_IDEA_STATUS, IMPLEMENTED_IDEA_STATUS, INITIAL_IDEA_STATUS, SAVING_ESTIMATED_IDEA_STATUS } from '../lib/ideaStatus'
import { mceRepository } from '../repositories/mce.repository'
import { withMceSnapshot } from '../lib/mce/snapshot'
import { calculatePartAnnualVolume } from '../lib/part-volume/calculations'
import { parseVolumeSheet, type VolumeImportOptions } from '../lib/part-volume/workbook'
import { readImportMatrices, type ImportMatrix } from '../lib/import/workbook'
import { hasPermission, type Permission } from '../lib/permissions'
import { sha256Bytes } from '../lib/package/manifest'
import type { PartVolumeImportPayload, PartVolumeMappingRule } from '../types/part-volume'

export class DataService {


  constructor(private readonly repository: DataRepository) {}

  private volumeAuthorize(actor:Profile, permission:Permission) {
    if(!actor.active || !hasPermission(actor.role,permission))throw new Error('Seu perfil não possui permissão para esta operação.')
  }
  getPartVolumeCatalog(actor:Profile) {this.volumeAuthorize(actor,'partVolume.view');return this.repository.getPartVolumeCatalog()}
  searchPartVolumeParts(query:string,actor:Profile) {this.volumeAuthorize(actor,'partVolume.view');return this.repository.searchPartVolumeParts(query)}
  async calculatePartAnnualVolume(partId:string,year:number,actor:Profile) {
    this.volumeAuthorize(actor,'partVolume.view')
    return calculatePartAnnualVolume(await this.repository.getPartVolumeData(partId,year),year)
  }
  readPartVolumeFile(file:File,actor:Profile) {this.volumeAuthorize(actor,'partVolume.manageData');return readImportMatrices(file)}
  async previewPartVolumeImport(file:File,sheet:ImportMatrix,options:VolumeImportOptions,actor:Profile) {
    this.volumeAuthorize(actor,options.kind==='ppl'?'partVolume.importPpl':'partVolume.importBusinessPlan')
    const buffer=await file.arrayBuffer(), optionBytes=new TextEncoder().encode(JSON.stringify({...options,sheet:sheet.name}))
    const input=new Uint8Array(buffer.byteLength+optionBytes.length);input.set(new Uint8Array(buffer));input.set(optionBytes,buffer.byteLength)
    const hash=await sha256Bytes(input)
    const parsed=parseVolumeSheet(sheet,options,{id:crypto.randomUUID(),kind:options.kind,year:options.kind==='bp'?options.year:null,fileName:file.name,fileHash:hash,
      importedAt:new Date().toISOString(),importedBy:actor.id,rowCount:0,configurationCount:0,applicationCount:0,warnings:[],status:'completed',coverageComplete:options.coverageComplete})
    const counts=await this.repository.previewPartVolumeImport(parsed.payload)
    return {...parsed,...counts}
  }
  importPartVolume(payload:PartVolumeImportPayload,actor:Profile) {
    this.volumeAuthorize(actor,payload.job.kind==='ppl'?'partVolume.importPpl':'partVolume.importBusinessPlan')
    return this.repository.importPartVolume({...payload,job:{...payload.job,importedBy:actor.id}})
  }
  savePartVolumeMapping(rule:PartVolumeMappingRule,actor:Profile) {this.volumeAuthorize(actor,'partVolume.manageRules');return this.repository.savePartVolumeMapping(rule)}

  async getSnapshot() {
    const snapshot=await this.repository.getSnapshot()
    try {return withMceSnapshot(snapshot,await mceRepository.load())}
    catch(reason) {
      // Allow the pre-migration app to open; the MCE workspace reports migration errors explicitly.
      const code=(reason as {code?:string})?.code
      if(code==='PGRST202'||code==='42883')return snapshot
      throw reason
    }
  }
  markNotificationsRead(ids:string[],actorId:string){return this.repository.markNotificationsRead(ids,actorId)}
  createIdea(draft: IdeaDraft) { return this.repository.createIdea(draft) }
  updateIdea(id: string, changes: Partial<Idea>) { return this.repository.updateIdea(id, changes) }
  getIdeaEvidence(ideaId: string) { return this.repository.getIdeaEvidence(ideaId) }
  saveIdeaEvidence(ideaId: string, changes: IdeaEvidenceChanges) { return this.repository.saveIdeaEvidence(ideaId, changes) }
  async listGeneratedReports() { return (await this.repository.getSnapshot()).generatedReports }
  async generateReport(data: AppSnapshot, filters: ReportFilterRequest, profile: Profile) {
    const date = new Date().toISOString().slice(0, 10)
    const pending = await this.repository.createGeneratedReport({ name: `${filters.reportTitle ?? reportLabels[filters.type]} · ${date}`, filters, generatedBy: profile.id, generatedByName: profile.name })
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
      brainstorm: ideas.filter((idea) => idea.status === INITIAL_IDEA_STATUS).length,
      registered: ideas.filter((idea) => idea.status === 'Registrada (LI2)').length,
      savingEstimated: ideas.filter((idea) => idea.status === SAVING_ESTIMATED_IDEA_STATUS).length,
      approved: ideas.filter((idea) => idea.status === APPROVED_IDEA_STATUS).length,
      implemented: ideas.filter((idea) => idea.status === IMPLEMENTED_IDEA_STATUS).length,
      openActions,
    }
  }
}
