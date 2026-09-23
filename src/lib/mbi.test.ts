import { describe, expect, it } from 'vitest'
import { buildMbiId, isCanonicalMbiId, parseMbiId } from './mbi'

describe('MBI identifier', () => {
  it('builds the canonical identifier and pads the number', () => {
    expect(buildMbiId(9, 2026, 73)).toBe('MBI-9-2026-0073')
    expect(buildMbiId(3, 2026, 3)).toBe('MBI-3-2026-0003')
  })

  it('accepts only valid month, year and number values', () => {
    expect(buildMbiId(0, 2026, 1)).toBeUndefined()
    expect(buildMbiId(13, 2026, 1)).toBeUndefined()
    expect(buildMbiId(1, 2026, 0)).toBeUndefined()
    expect(buildMbiId(1, 2026, 1.5)).toBeUndefined()
    expect(buildMbiId(1, 2026, 10000)).toBeUndefined()
  })

  it('parses only canonical identifiers', () => {
    expect(parseMbiId('MBI-10-2025-0228')).toEqual({ month: 10, year: 2025, number: 228 })
    expect(isCanonicalMbiId('MBI-3-2026-0003')).toBe(true)
    expect(isCanonicalMbiId('MBI-03-2026-0003')).toBe(false)
    expect(isCanonicalMbiId('MBI-3-26-0003')).toBe(false)
  })
})
