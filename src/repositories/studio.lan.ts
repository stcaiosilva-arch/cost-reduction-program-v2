import type { LocalStudioRepository } from './studio.local'
import type { PackageRevision } from '../types/studio'
import { lanRpc } from '../services/lanTransport'
import { exportPackageInWorker } from '../lib/package/export-client'
import { sha256Bytes } from '../lib/package/manifest'
import type { PackageExport } from '../types/studio'

const implementation={
  async generatePackageExport(revisionId:string){
    const revision=await lanRpc<PackageRevision>('studio.getPackageRevision',revisionId)
    const output=await exportPackageInWorker(revision)
    const hash=await sha256Bytes(new Uint8Array(await output.blob.arrayBuffer()))
    const record:PackageExport={id:revision.id,revisionId,userId:revision.userId,status:'completed',fileName:output.filename,hash,createdAt:new Date().toISOString()}
    return {record,blob:output.blob}
  },
}
export const lanStudioRepository=new Proxy(implementation,{get(target,key){if(typeof key!=='string')return undefined;if(key in target)return target[key as keyof typeof target];return (...args:unknown[])=>lanRpc(`studio.${key}`,...args)}}) as unknown as LocalStudioRepository
