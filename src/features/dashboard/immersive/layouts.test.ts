import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultLayouts, gridColumns, keyboardLayout, layoutKey, loadLayouts, saveLayouts, validLayout, type Breakpoint } from './layouts'
import type { DashboardPageId } from './model'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('immersive layouts', () => {
  it('provides valid non-overlapping defaults for all pages and breakpoints', () => {
    const layouts = defaultLayouts()
    for (const page of Object.keys(layouts) as DashboardPageId[]) {
      for (const bp of Object.keys(gridColumns) as Breakpoint[]) expect(validLayout(layouts[page][bp], page, bp)).toBe(true)
    }
  })

  it('saves each account and breakpoint separately', () => {
    const layouts = defaultLayouts()
    layouts.executive.desktop = layouts.executive.desktop.map(row => ({ ...row, y: row.y + 2 }))
    expect(saveLayouts('alice', layouts)).toBe(true)
    expect(loadLayouts('alice')).toEqual(layouts)
    expect(loadLayouts('bob')).toEqual(defaultLayouts())
  })

  it('adds the Highcharts page to older v1 layouts without resetting existing customizations', () => {
    const layouts = defaultLayouts()
    layouts.executive.desktop = layouts.executive.desktop.map(row => row.i === 'target' ? { ...row, h: 2 } : row)
    const { highcharts: omitted, ...oldPages } = layouts
    expect(omitted.desktop).toHaveLength(1)
    localStorage.setItem(layoutKey('alice'), JSON.stringify({ version: 1, layouts: oldPages }))
    const restored = loadLayouts('alice')
    expect(restored.executive.desktop).toEqual(layouts.executive.desktop)
    expect(restored.highcharts).toEqual(defaultLayouts().highcharts)
  })

  it('recovers invalid JSON, versions, duplicate ids, overlaps and out-of-bounds coordinates', () => {
    for (const value of ['{', JSON.stringify({ version: 100 })]) {
      localStorage.setItem(layoutKey('alice'), value)
      expect(loadLayouts('alice')).toEqual(defaultLayouts())
    }
    const layouts = defaultLayouts()
    const invalid = layouts.executive.desktop.map(row => ({ ...row }))
    invalid[0].x = 12
    expect(validLayout(invalid, 'executive', 'desktop')).toBe(false)
    invalid[0].x = invalid[1].x
    expect(validLayout(invalid, 'executive', 'desktop')).toBe(false)
    invalid[0].i = invalid[1].i
    expect(validLayout(invalid, 'executive', 'desktop')).toBe(false)
  })

  it('continues with defaults and reports failed persistence when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('unavailable') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(loadLayouts('alice')).toEqual(defaultLayouts())
    expect(saveLayouts('alice', defaultLayouts())).toBe(false)
  })

  it('moves by keyboard without overlaps and resizes only inside available bounds', () => {
    const layout = defaultLayouts().squads.desktop
    const moved = keyboardLayout(layout, 'squad-ranking', 'ArrowRight', false, 12)
    expect(validLayout(moved, 'squads', 'desktop')).toBe(true)
    expect(moved).not.toEqual(layout)
    const shrunk = keyboardLayout(layout, 'squad-ranking', 'ArrowLeft', true, 12)
    expect(shrunk.find(row => row.i === 'squad-ranking')?.w).toBe(5)
    const blocked = keyboardLayout(layout, 'squad-ranking', 'ArrowRight', true, 12)
    expect(blocked).toEqual(layout)
    expect(layout[0].w).toBe(6)
  })
})
