export async function lanRequest<T>(path:string,method='GET',payload?:unknown):Promise<T> {
  const response=await fetch('/api/local-db'+path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload),cache:'no-store'})
  const data=await response.json() as T & {error?:string}
  if(!response.ok){if(response.status===401&&!path.startsWith('/auth/'))window.dispatchEvent(new Event('crp-session-expired'));throw new Error(data?.error??'Falha na API compartilhada.')}
  return data
}
export const lanRpc = <T,>(method:string,...args:unknown[]) => lanRequest<T>('/rpc','POST',{method,args})
export async function encodeFile(file:Blob):Promise<{data:string;mimeType:string}> {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('Falha ao ler arquivo.'));reader.onload=()=>resolve({data:String(reader.result).split(',')[1],mimeType:file.type});reader.readAsDataURL(file)})
}
