import Dexie, { type EntityTable } from 'dexie'
import type { AppSnapshot, GeneratedReport, Idea, Meeting, Profile, ProgramAction, Squad } from '../../types/domain'

class CostReductionDB extends Dexie {
  ideas!: EntityTable<Idea, 'id'>
  squads!: EntityTable<Squad, 'id'>
  profiles!: EntityTable<Profile, 'id'>
  meetings!: EntityTable<Meeting, 'id'>
  actions!: EntityTable<ProgramAction, 'id'>
  dashboard!: EntityTable<{ id: string; snapshot: AppSnapshot; cachedAt: string }, 'id'>
  generatedReports!: EntityTable<GeneratedReport, 'id'>
  reportFiles!: EntityTable<{ id: string; blob: Blob }, 'id'>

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
