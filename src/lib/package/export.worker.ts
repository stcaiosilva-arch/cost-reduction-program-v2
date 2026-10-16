/// <reference lib="webworker" />
import { generateWorkbook } from './generate'
import { loadPackageTemplate } from './manifest'
self.onmessage=async(event)=>{
  try { const result=await generateWorkbook(await loadPackageTemplate(),event.data.data,String(event.data.revision));self.postMessage({bytes:result.bytes,filename:result.filename},[result.bytes.buffer]) }
  catch(reason){self.postMessage({error:reason instanceof Error?reason.message:'Falha ao gerar XLSM.'})}
}
