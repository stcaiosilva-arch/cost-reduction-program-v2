import { localDb } from '../database/localDb'
import type { PackageDraft } from '../../types/studio'

const lifetime = 30 * 86400000
export async function saveStudioDraft(draft: PackageDraft) {
  const now = Date.now()
  await localDb.studioDrafts.put({...draft, updatedAt: new Date(now).toISOString(), expiresAt: new Date(now+lifetime).toISOString()})
}
export async function loadStudioDraft(userId: string, id: string) {
  const draft = await localDb.studioDrafts.get([userId,id])
  if (!draft) return undefined
  if (Date.parse(draft.expiresAt) < Date.now()) { await localDb.studioDrafts.delete([userId,id]); return undefined }
  if (draft.schemaVersion !== 1) throw new Error('Rascunho de uma versão incompatível. Descarte ou retome na versão correspondente.')
  return draft
}
export async function discardStudioDraft(userId: string, id: string) { await localDb.studioDrafts.delete([userId,id]) }
