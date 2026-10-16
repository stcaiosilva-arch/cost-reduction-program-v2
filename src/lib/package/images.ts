export const photoLimits = { bytes: 12 * 1024 * 1024, pixels: 50_000_000 }
export async function normalizePackagePhoto(file: File, frameRatio: number): Promise<Blob> {
  if (file.size > photoLimits.bytes) throw new Error('A imagem deve ter até 12 MB.')
  const bytes = new Uint8Array(await file.slice(0,16).arrayBuffer())
  const jpeg = bytes[0]===255 && bytes[1]===216
  const png = bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71
  const webp = String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP'
  if (!jpeg&&!png&&!webp) throw new Error('Use uma imagem JPG, PNG ou WebP válida.')
  const image = await createImageBitmap(file, { imageOrientation:'from-image' })
  try {
    if (image.width * image.height > photoLimits.pixels) throw new Error('A imagem excede 50 megapixels.')
    const canvas = document.createElement('canvas'); canvas.width=1200; canvas.height=Math.round(1200/frameRatio)
    const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('Não foi possível preparar a imagem.')
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    const scale=Math.min(canvas.width/image.width,canvas.height/image.height),w=image.width*scale,h=image.height*scale
    ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h)
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Falha ao converter a imagem.')),'image/jpeg',.85))
  } finally { image.close() }
}
export function blobDataUrl(blob: Blob): Promise<string> { return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Falha ao ler foto.'));reader.readAsDataURL(blob)}) }
