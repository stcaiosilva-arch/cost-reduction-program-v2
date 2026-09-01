import Dexie, { type EntityTable } from 'dexie'
import type { AppSnapshot, GeneratedReport, Idea, IdeaAttachment, Meeting, Profile, ProgramAction, Squad } from '../../types/domain'

class CostReductionDB extends Dexie {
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

  constructor() {
    super('CostReductionDB')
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
