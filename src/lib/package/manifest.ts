import { sha256 } from '@noble/hashes/sha2.js'

export const packageManifest = {
  id: 'hyundai-package', version: '2026-10-14', calculationVersion: 'geometry-1', sheet: 'TEMPLATE',
  sha256: 'e43dfe219bbe786eb57062c3b9cba760c9cec05af68dba97f5f0925c7b9a9d2c',
  vbaSha256: '445f7493ec53879ceb50ae7b659e3d92be802f103788c19e10d98a3bcbf724a4',
  url: '/templates/package-v1.xlsm', models: ['BR2', 'SU2B', 'BC4'],
  modelMappings: { BC4B: 'BC4', BR2: 'BR2', SU2B: 'SU2B' }, mappingVersion: 'approved-2026-10-14',
  allowedParts: ['xl/worksheets/sheet1.xml','xl/drawings/drawing1.xml','xl/media/image3.jpeg','xl/media/image4.jpeg','xl/workbook.xml'],
} as const
export async function sha256Bytes(bytes: Uint8Array) {
  const digest = globalThis.crypto?.subtle
    ? new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer))
    : sha256(bytes)
  return Array.from(digest).map(v=>v.toString(16).padStart(2,'0')).join('')
}
export async function loadPackageTemplate() {
  const response = await fetch(packageManifest.url)
  if (!response.ok) throw new Error('Template indisponível. O rascunho foi preservado.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (await sha256Bytes(bytes) !== packageManifest.sha256) throw new Error('Template incompatível: assinatura diferente do original homologável.')
  return bytes
}
