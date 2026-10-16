import type { PackageRevision } from '../../types/studio'
import { MIME } from './schema'
export function exportPackageInWorker(revision: PackageRevision): Promise<{blob:Blob;filename:string}> {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./export.worker.ts',import.meta.url),{type:'module'})
    worker.onmessage=event=>{worker.terminate();if(event.data.error)reject(new Error(event.data.error));else resolve({blob:new Blob([event.data.bytes],{type:MIME}),filename:event.data.filename})}
    worker.onerror=()=>{worker.terminate();reject(new Error('O gerador local não respondeu. O rascunho continua salvo.'))}
    worker.postMessage({data:revision.data,revision:revision.revision})
  })
}
