import { collides, moveElement, verticalCompactor, type Layout, type LayoutItem } from 'react-grid-layout'
import type { DashboardPageId } from './model'

export type Breakpoint = 'desktop' | 'tablet' | 'mobile'
export type SavedLayouts = Record<DashboardPageId, Record<Breakpoint, Layout>>
export const gridColumns = { desktop: 12, tablet: 6, mobile: 2 }
export const widgetIds: Record<DashboardPageId, string[]> = {
  executive: ['target', 'actual', 'achievement', 'forecast', 'gap', 'monthly', 'cumulative', 'departments'],
  squads: ['squad-ranking', 'squad-comparison', 'squad-approval', 'squad-table'],
  ideas: ['idea-total', 'idea-approved', 'idea-implemented', 'idea-approval', 'stages', 'idea-ranking', 'idea-table'],
  highcharts: ['highcharts-squads'],
}
const isKpi = (id: string) => ['target', 'actual', 'achievement', 'forecast', 'gap', 'idea-total', 'idea-approved', 'idea-implemented', 'idea-approval'].includes(id)
const item = (i: string, x: number, y: number, w: number, h: number): LayoutItem => ({ i, x, y, w, h, minW: isKpi(i) ? 1 : 2, minH: isKpi(i) ? 2 : 4, maxH: 100 })

export function defaultLayout(page: DashboardPageId, breakpoint: Breakpoint): Layout {
  const ids = widgetIds[page]
  if (page === 'highcharts') return [item('highcharts-squads', 0, 0, gridColumns[breakpoint], 12)]
  if (breakpoint === 'desktop') {
    if (page === 'executive') return [item('target', 0, 0, 2, 3), item('actual', 2, 0, 3, 3), item('achievement', 5, 0, 3, 3), item('forecast', 8, 0, 2, 3), item('gap', 10, 0, 2, 3), item('monthly', 0, 3, 5, 9), item('cumulative', 5, 3, 4, 9), item('departments', 9, 3, 3, 9)]
    if (page === 'squads') return ids.map((id, index) => item(id, index % 2 * 6, Math.floor(index / 2) * 6, 6, 6))
    return [...ids.slice(0, 4).map((id, index) => item(id, index * 3, 0, 3, 3)), item('stages', 0, 3, 4, 4), item('idea-ranking', 0, 7, 4, 5), item('idea-table', 4, 3, 8, 9)]
  }
  const cols = gridColumns[breakpoint]
  let y = 0, x = 0
  return ids.map(id => {
    const w = isKpi(id) && breakpoint === 'tablet' ? 2 : cols
    if (x + w > cols) { x = 0; y += 3 }
    if (!isKpi(id) && x) { x = 0; y += 3 }
    const h = isKpi(id) ? 3 : 6
    const result = item(id, x, y, w, h)
    x += w
    if (x >= cols) { x = 0; y += h }
    return result
  })
}

export function defaultLayouts(): SavedLayouts {
  return Object.fromEntries((Object.keys(widgetIds) as DashboardPageId[]).map(page => [page,
    Object.fromEntries((Object.keys(gridColumns) as Breakpoint[]).map(bp => [bp, defaultLayout(page, bp)])),
  ])) as SavedLayouts
}

export const layoutKey = (userId: string) => `crp-immersive-layout:v1:${encodeURIComponent(userId)}`

export function validLayout(value: unknown, page: DashboardPageId, bp: Breakpoint): value is Layout {
  if (!Array.isArray(value) || value.length !== widgetIds[page].length) return false
  const ids = new Set<string>()
  for (const row of value) {
    if (!row || !widgetIds[page].includes(row.i) || ids.has(row.i)) return false
    ids.add(row.i)
    if (!['x', 'y', 'w', 'h'].every(key => Number.isSafeInteger(row[key]))) return false
    const defaults = defaultLayout(page, bp).find(v => v.i === row.i)!
    if (row.x < 0 || row.y < 0 || row.y > 500 || row.h > 100 || row.w < defaults.minW! || row.h < defaults.minH! || row.x + row.w > gridColumns[bp]) return false
  }
  return !value.some((row, index) => value.slice(index + 1).some(other => collides(row, other)))
}

export function loadLayouts(userId: string): SavedLayouts {
  const result = defaultLayouts()
  try {
    const raw = JSON.parse(localStorage.getItem(layoutKey(userId)) ?? 'null')
    if (raw?.version !== 1) return result
    for (const page of Object.keys(widgetIds) as DashboardPageId[]) {
      for (const bp of Object.keys(gridColumns) as Breakpoint[]) {
        const stored: unknown = raw.layouts?.[page]?.[bp]
        if (validLayout(stored, page, bp)) {
          result[page][bp] = stored.map(row => ({ ...defaultLayout(page, bp).find(v => v.i === row.i)!, x: row.x, y: row.y, w: row.w, h: row.h }))
        }
      }
    }
  } catch { /* Invalid or unavailable storage falls back to the initial layouts. */ }
  return result
}

export function saveLayouts(userId: string, layouts: SavedLayouts): boolean {
  try { localStorage.setItem(layoutKey(userId), JSON.stringify({ version: 1, layouts })); return true }
  catch { return false }
}

export function keyboardLayout(layout: Layout, id: string, key: string, resize: boolean, cols: number): Layout {
  const next = layout.map(row => ({ ...row }))
  const selected = next.find(row => row.i === id)
  if (!selected) return layout
  const dx = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0
  const dy = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0
  if (resize) {
    selected.w = Math.max(selected.minW ?? 1, Math.min(cols - selected.x, selected.w + dx))
    selected.h = Math.max(selected.minH ?? 1, Math.min(100, selected.h + dy))
    if (next.some(row => row.i !== id && collides(row, selected))) return layout
    return next
  }
  const moved = moveElement(next, selected, Math.max(0, Math.min(cols - selected.w, selected.x + dx)), Math.max(0, Math.min(500, selected.y + dy)), true, false, 'vertical', cols)
  return verticalCompactor.compact(moved, cols)
}
