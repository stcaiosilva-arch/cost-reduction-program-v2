import type { EmployeeLink, PackageDraft, PackageRevision, PackageExport } from '../../types/studio'
import type { PackageParticipant } from '../package/participants'
import type { ParticipantMembershipChange } from '../../repositories/participants.local'
import Dexie, { type EntityTable } from 'dexie'
import type { AppSnapshot, GeneratedReport, Idea, IdeaAttachment, ImportJob, Meeting, Profile, ProgramAction, ProgramImportPayload, Squad } from '../../types/domain'
import type { MceActual, MceClosure, MceConfiguration, MceEvent, MceForecast } from '../../types/mce'
import type { PartVolumePart, PartVolumeVehicleConfig, PartVolumeApplication, BusinessPlanEntry, PartVolumeMappingRule, PartVolumeImportJob } from '../../types/part-volume'

class CostReductionDB extends Dexie {
  userAudit!: EntityTable<import('../permissions/userManagement').UserAudit,'id'>
  studioParticipants!: EntityTable<PackageParticipant,'id'>
  participantMembershipChanges!: EntityTable<ParticipantMembershipChange,'id'>
  studioDrafts!: import('dexie').Table<PackageDraft,[string,string]>
  employees!: EntityTable<EmployeeLink,'id'>
  packageRevisions!: EntityTable<PackageRevision,'id'>
  packageExports!: EntityTable<PackageExport,'id'>
  packageFiles!: EntityTable<{id:string;blob:Blob},'id'>
  studioSubmissions!: EntityTable<{id:string;ideaId:string;userId:string},'id'>

  volumeParts!: import('dexie').Table<PartVolumePart, [string,string]>
  volumeConfigs!: import('dexie').Table<PartVolumeVehicleConfig, [string,string]>
  volumeApplications!: import('dexie').Table<PartVolumeApplication, [string,string]>
  volumeBusinessPlan!: import('dexie').Table<BusinessPlanEntry, [string,string]>
  volumeRules!: EntityTable<PartVolumeMappingRule,'id'>
  volumeImports!: EntityTable<PartVolumeImportJob,'id'>
  ideas!: EntityTable<Idea, 'id'>
  squads!: EntityTable<Squad, 'id'>
  profiles!: EntityTable<Profile, 'id'>
  meetings!: EntityTable<Meeting, 'id'>
  actions!: EntityTable<ProgramAction, 'id'>
  dashboard!: EntityTable<{ id: string; snapshot: AppSnapshot; cachedAt: string }, 'id'>
  generatedReports!: EntityTable<GeneratedReport, 'id'>
  reportFiles!: EntityTable<{ id: string; blob: Blob }, 'id'>
  ideaAttachments!: EntityTable<IdeaAttachment, 'id'>
  ideaAttachmentFiles!: EntityTable<{ id: string; blob: Blob }, 'id'>
  importJobs!: EntityTable<ImportJob, 'id'>
  importState!: EntityTable<{ id: string; payload: ProgramImportPayload }, 'id'>
  mceConfigurations!: EntityTable<MceConfiguration, 'ideaId'>
  mceForecasts!: import('dexie').Table<MceForecast, [string, string]>
  mceActuals!: import('dexie').Table<MceActual, [string, string]>
  mceClosures!: EntityTable<MceClosure, 'month'>
  mceEvents!: EntityTable<MceEvent, 'id'>

  constructor() {
    super('CostReductionDB')
    this.version(9).stores({userAudit:'id, userId, at'})
    this.version(8).stores({studioParticipants:'id, hmc, squadId, squadCode',participantMembershipChanges:'id, participantId, changedAt'})
    this.version(7).stores({studioDrafts:'[userId+id], userId, flow, expiresAt',employees:'id, hmc, profileId, squadId', packageRevisions:'id, userId, ideaId, [userId+idempotencyKey], createdAt',packageExports:'id, revisionId, userId',packageFiles:'id',studioSubmissions:'id, userId'})
    this.version(6).stores({volumeParts:'[sourceImportId+id], sourceImportId, searchKey, partNumber',
      volumeConfigs:'[sourceImportId+id], sourceImportId',volumeApplications:'[sourceImportId+id], [sourceImportId+partId], sourceImportId',
      volumeBusinessPlan:'[sourceImportId+id], sourceImportId, year',volumeRules:'id',volumeImports:'id, kind, year, importedAt, fileHash'})
    this.version(1).stores({
      ideas: 'id, code, status, squadId, type, owner',
      squads: 'id, name, leader',
      profiles: 'id, email, role, squadId',
      meetings: 'id, squadId, date, type',
      actions: 'id, squadId, status, dueDate, owner',
      dashboard: 'id, cachedAt',
    })
    this.version(2).stores({
      ideas: 'id, code, status, squadId, type, owner', squads: 'id, name, leader', profiles: 'id, email, role, squadId',
      meetings: 'id, squadId, date, type', actions: 'id, squadId, status, dueDate, owner', dashboard: 'id, cachedAt',
      generatedReports: 'id, type, status, generatedBy, createdAt', reportFiles: 'id',
    })
    this.version(3).stores({
      ideas: 'id, code, status, squadId, type, owner', squads: 'id, name, leader', profiles: 'id, email, role, squadId',
      meetings: 'id, squadId, date, type', actions: 'id, squadId, status, dueDate, owner', dashboard: 'id, cachedAt',
      generatedReports: 'id, type, status, generatedBy, createdAt', reportFiles: 'id',
      ideaAttachments: 'id, ideaId, kind, [ideaId+kind], createdAt', ideaAttachmentFiles: 'id',
    })
    this.version(4).stores({
      ideas: 'id, code, status, squadId, type, owner', squads: 'id, name, leader', profiles: 'id, email, role, squadId',
      meetings: 'id, squadId, date, type', actions: 'id, squadId, status, dueDate, owner', dashboard: 'id, cachedAt',
      generatedReports: 'id, type, status, generatedBy, createdAt', reportFiles: 'id',
      ideaAttachments: 'id, ideaId, kind, [ideaId+kind], createdAt', ideaAttachmentFiles: 'id',
      importJobs: 'id, createdAt, status, fileHash', importState: 'id',
    })
    this.version(5).stores({
      ideas: 'id, code, status, squadId, type, owner', squads: 'id, name, leader', profiles: 'id, email, role, squadId',
      meetings: 'id, squadId, date, type', actions: 'id, squadId, status, dueDate, owner', dashboard: 'id, cachedAt',
      generatedReports: 'id, type, status, generatedBy, createdAt', reportFiles: 'id',
      ideaAttachments: 'id, ideaId, kind, [ideaId+kind], createdAt', ideaAttachmentFiles: 'id',
      importJobs: 'id, createdAt, status, fileHash', importState: 'id',
      mceConfigurations: 'ideaId, method, bpYear, epiDate',
      mceForecasts: '[ideaId+month], month, ideaId',
      mceActuals: '[ideaId+month], month, ideaId, resolution',
      mceClosures: 'month, status, updatedAt',
      mceEvents: 'id, month, ideaId, at, action',
    })
  }
}

export async function getLocalReports() { return localDb.generatedReports.orderBy('createdAt').reverse().toArray() }
export async function putLocalReport(report: GeneratedReport, blob?: Blob) {
  await localDb.transaction('rw', [localDb.generatedReports, localDb.reportFiles], async () => {
    await localDb.generatedReports.put(report)
    if (blob) await localDb.reportFiles.put({ id: report.id, blob })
  })
}
export async function getLocalReportFile(id: string) { return (await localDb.reportFiles.get(id))?.blob }

export async function getLocalIdeaAttachments(ideaId: string) {
  return localDb.ideaAttachments.where('ideaId').equals(ideaId).toArray()
}

export async function getLocalIdeaAttachmentFile(id: string) {
  return (await localDb.ideaAttachmentFiles.get(id))?.blob
}

export async function putLocalIdeaAttachment(attachment: IdeaAttachment, blob: Blob) {
  await localDb.transaction('rw', [localDb.ideaAttachments, localDb.ideaAttachmentFiles], async () => {
    const current = await localDb.ideaAttachments.where('[ideaId+kind]').equals([attachment.ideaId, attachment.kind]).first()
    if (current && current.id !== attachment.id) {
      await localDb.ideaAttachments.delete(current.id)
      await localDb.ideaAttachmentFiles.delete(current.id)
    }
    await localDb.ideaAttachments.put(attachment)
    await localDb.ideaAttachmentFiles.put({ id: attachment.id, blob })
  })
}

export async function deleteLocalIdeaAttachment(id: string) {
  await localDb.transaction('rw', [localDb.ideaAttachments, localDb.ideaAttachmentFiles], async () => {
    await localDb.ideaAttachments.delete(id)
    await localDb.ideaAttachmentFiles.delete(id)
  })
}

export const localDb = new CostReductionDB()

export async function cacheSnapshot(snapshot: AppSnapshot) {
  await localDb.transaction('rw', [localDb.ideas, localDb.squads, localDb.profiles, localDb.meetings, localDb.actions, localDb.dashboard], async () => {
    await Promise.all([
      localDb.ideas.bulkPut(snapshot.ideas), localDb.squads.bulkPut(snapshot.squads),
      localDb.profiles.bulkPut(snapshot.profiles), localDb.meetings.bulkPut(snapshot.meetings), localDb.actions.bulkPut(snapshot.actions),
    ])
    await localDb.dashboard.put({ id: 'latest', snapshot, cachedAt: new Date().toISOString() })
  })
}

export async function getCachedSnapshot() {
  return (await localDb.dashboard.get('latest'))?.snapshot
}

export async function getLocalImportPayload() { return (await localDb.importState.get('latest'))?.payload }
export async function getLocalImportJobs() { return localDb.importJobs.orderBy('createdAt').reverse().limit(20).toArray() }

export async function persistLocalImport(snapshot: AppSnapshot, payload: ProgramImportPayload, job: ImportJob) {
  await localDb.transaction('rw', [localDb.ideas, localDb.squads, localDb.profiles, localDb.meetings, localDb.actions, localDb.dashboard, localDb.generatedReports, localDb.importJobs, localDb.importState, localDb.mceConfigurations, localDb.mceForecasts, localDb.mceActuals, localDb.mceClosures, localDb.mceEvents], async () => {
    const [previous, configurations, forecasts, actuals, closures] = await Promise.all([
      getLocalImportPayload(), localDb.mceConfigurations.toArray(), localDb.mceForecasts.toArray(), localDb.mceActuals.toArray(), localDb.mceClosures.toArray(),
    ])
    const retained = new Set(snapshot.ideas.map(idea => idea.id))
    if ([...configurations, ...forecasts, ...actuals].some(row => !retained.has(row.ideaId))) {
      throw new Error('A importação removeria ideias vinculadas ao MCE. Preserve seus IDs e registros financeiros.')
    }
    const changedMonths = new Set<string>()
    const signature = (row: Record<string, unknown>) => JSON.stringify(Object.entries(row).sort(([a], [b]) => a.localeCompare(b)))
    const rowKey = (row: Record<string, unknown>) => `${String(row.idea_mbi_id).toLowerCase()}|${String(row.reference_month).slice(0, 7)}-01`
    for (const domain of ['forecasts', 'actuals'] as const) {
      const before = new Map((previous?.[domain] ?? []).map(row => [rowKey(row), row]))
      const after = new Map(payload[domain].map(row => [rowKey(row), row]))
      for (const key of new Set([...before.keys(), ...after.keys()])) {
        if (signature(before.get(key) ?? {}) === signature(after.get(key) ?? {})) continue
        const row = after.get(key) ?? before.get(key)!
        const month = `${String(row.reference_month).slice(0, 7)}-01`
        if (closures.some(closure => closure.month === month && closure.status === 'closed')) {
          throw new Error(`A competência ${month.slice(0, 7)} está fechada. Reabra com justificativa antes de importar alterações.`)
        }
        const idea = snapshot.ideas.find(idea => idea.mbiId?.toLowerCase() === String(row.idea_mbi_id).toLowerCase())
        if (forecasts.some(forecast => forecast.ideaId === idea?.id && forecast.month === month && forecast.basis)) {
          throw new Error('Esta ideia/competência possui snapshots MCE. Ajuste o BP ou o REAL pelos assistentes MCE.')
        }
        changedMonths.add(month)
      }
    }
    // Imports and closings share the same IndexedDB transaction scope. A stale wizard
    // must reload after an import instead of closing with the old financial basis.
    for (const month of changedMonths) {
      const current = closures.find(closure => closure.month === month)
      if (current) await localDb.mceClosures.put({ ...current, revision: current.revision + 1, updatedAt: job.createdAt })
      await localDb.mceEvents.add({ id: crypto.randomUUID(), month, ideaId: null, action: 'imported', actor: job.createdByName, at: job.createdAt, reason: `Importação ${job.fileName} (${job.id})` })
    }
    await Promise.all([localDb.ideas.clear(), localDb.squads.clear(), localDb.profiles.clear(), localDb.meetings.clear(), localDb.actions.clear(), localDb.generatedReports.clear()])
    await Promise.all([
      localDb.ideas.bulkPut(snapshot.ideas), localDb.squads.bulkPut(snapshot.squads), localDb.profiles.bulkPut(snapshot.profiles),
      localDb.meetings.bulkPut(snapshot.meetings), localDb.actions.bulkPut(snapshot.actions), localDb.generatedReports.bulkPut(snapshot.generatedReports),
      localDb.dashboard.put({ id:'latest', snapshot, cachedAt:new Date().toISOString() }), localDb.importState.put({ id:'latest', payload }), localDb.importJobs.put(job),
    ])
  })
}

export async function clearAllLocalData(snapshot: AppSnapshot) {
  await localDb.transaction('rw', localDb.tables, async () => {
    await Promise.all(localDb.tables.map((table) => table.clear()))
    await localDb.dashboard.put({ id:'latest', snapshot, cachedAt:new Date().toISOString() })
  })
}
