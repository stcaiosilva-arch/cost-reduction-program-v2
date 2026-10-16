// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { webcrypto } from 'node:crypto'
import { randomUUID } from '../utils/uuid'
import { packageManifest, sha256Bytes } from './manifest'

afterEach(()=>vi.unstubAllGlobals())
describe('HTTP LAN compatibility',()=>{
  it('generates distinct v4 identifiers without randomUUID or subtle',()=>{
    vi.stubGlobal('crypto',{getRandomValues:webcrypto.getRandomValues.bind(webcrypto)})
    const ids=Array.from({length:100},()=>randomUUID())
    expect(new Set(ids).size).toBe(100)
    for(const id of ids)expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
  it('verifies the original template and VBA using the SHA-256 fallback',async()=>{
    vi.stubGlobal('crypto',{getRandomValues:webcrypto.getRandomValues.bind(webcrypto)})
    const template=new Uint8Array(readFileSync('public/templates/package-v1.xlsm'))
    expect(await sha256Bytes(template)).toBe(packageManifest.sha256)
    expect(await sha256Bytes(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
