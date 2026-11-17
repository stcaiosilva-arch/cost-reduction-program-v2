import type { DataRepository } from './contracts'
import type { GeneratedReport, IdeaEvidence, IdeaEvidenceChanges, ResetResult } from '../types/domain'
import { encodeFile, lanRequest, lanRpc } from '../services/lanTransport'

async function evidence(ideaId:string,changes:IdeaEvidenceChanges):Promise<IdeaEvidence> {
  const files:Record<string,unknown>={}
  for(const kind of ['before','after'] as const){const file=changes[kind];if(file===undefined)continue;files[kind]=file===null?null:{...await encodeFile(file),name:file.name}}
  return lanRpc('saveIdeaEvidence',ideaId,files)
}
const overrides = {
  async markNotificationsRead(ids:string[]){await lanRpc('notifications.markRead',ids)},
  saveIdeaEvidence:evidence,
  async completeGeneratedReport(id:string,fileName:string,file:Blob){return lanRpc<GeneratedReport>('completeGeneratedReport',id,fileName,await encodeFile(file))},
  async downloadGeneratedReport(report:GeneratedReport){const file=await lanRpc<{data:string;mimeType:string}>('downloadGeneratedReport',report);const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));return new Blob([bytes],{type:file.mimeType})},
  async resetTestData(confirmation:string){if(confirmation!=='LIMPAR DADOS DE TESTE')throw new Error('Digite a frase de confirmacao corretamente.');return lanRequest<ResetResult>('/reset','POST',{})},
}
/** Preserve the application's repository contract; all remaining calls execute on the host. */
export const lanRepository = new Proxy(overrides,{
  get(target,key){if(typeof key!=='string')return undefined;if(key in target)return target[key as keyof typeof target];return (...args:unknown[])=>lanRpc(key,...args)},
}) as unknown as DataRepository
