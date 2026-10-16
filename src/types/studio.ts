import type { PackagingReference } from '../lib/package/packaging'
import type { PackageData } from '../lib/package/schema'
import type { Draft } from '../lib/package/draft'
import type { calculate } from '../lib/package/calculate'
import type { Idea, IdeaDraft, Profile } from './domain'
import type { PackageParticipant } from '../lib/package/participants'

export interface EmployeeLink { id: string; hmc: string | null; name: string; departmentCode: string; department: string; squadId: string; squadCode: string; active: boolean; profileId?: string; sourceVersion: string; isScrumMaster?: boolean }
export interface PackageContext { year: number; demandSource: string; demandJustification: string; costsSource: string; costsDate: string; ideaId?: string; title: string; employeeId: string; participant?: PackageParticipant; submissionId?: string; pnReference?: PackagingReference; premisesVersion?: string; changes?: { case: "yes" | "no"; middle: "yes" | "no" } }
export interface PackageDraft { id: string; userId: string; flow: 'package' | 'idea' | 'import'; schemaVersion: 1; step: number; values: Draft; context: PackageContext; updatedAt: string; expiresAt: string; photos: { actual?: Blob; proposal?: Blob }; ideaValues?: Partial<IdeaDraft> }
export interface PackageRevision { id: string; userId: string; ideaId?: string; idempotencyKey: string; createdAt: string; data: PackageData; context: PackageContext; result: ReturnType<typeof calculate>; templateVersion: string; calculationVersion: string; beneficiary: EmployeeLink; revision: number; classification: 'technical-estimate' }
export interface PackageExport { id: string; revisionId: string; userId: string; status: 'generating' | 'completed' | 'failed'; fileName: string; hash?: string; storagePath?: string; error?: string; createdAt: string }
export interface IdeaSubmission { package?: { data: PackageData; context: PackageContext; idempotencyKey: string }; draft: IdeaDraft; employeeId: string; participant?: PackageParticipant; idempotencyKey: string }
export interface StudioRepository {
  findEmployees(query: string, actor: Profile): Promise<EmployeeLink[]>
  importEmployees(rows: EmployeeLink[], actor: Profile): Promise<void>
  linkEmployee(hmc: string, profileId: string, actor: Profile): Promise<void>
  savePackageRevision(input: { data: PackageData; context: PackageContext; idempotencyKey: string }, actor: Profile): Promise<PackageRevision>
  listPackageRevisions(ideaId: string | undefined, actor: Profile): Promise<PackageRevision[]>
  createStudioIdea(input: IdeaSubmission, actor: Profile): Promise<Idea>
  copyPackageSaving(revisionId: string, actor: Profile): Promise<void>
  generatePackageExport(revisionId: string, actor: Profile): Promise<{ record: PackageExport; blob: Blob }>
}
