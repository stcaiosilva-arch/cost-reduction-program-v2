import { act, cleanup, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EChart } from './EChart'
import type { DashboardChartOption } from './chartOptions'

const mocks = vi.hoisted(() => ({ init: vi.fn() }))
vi.mock('echarts/core', () => ({ init: mocks.init, use: vi.fn() }))
const charts: { setOption: ReturnType<typeof vi.fn>; resize: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn>; on: ReturnType<typeof vi.fn> }[] = []
const observers: { callback: () => void; disconnect: ReturnType<typeof vi.fn> }[] = []
let measuredWidth = 800
const first: DashboardChartOption = { series: [{ id: 'actual', type: 'bar', data: [100] }] }

beforeEach(() => {
  charts.length = 0; observers.length = 0; measuredWidth = 800
  mocks.init.mockReset().mockImplementation(() => {
    const chart = { setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn(), on: vi.fn() }
    charts.push(chart)
    return chart
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => measuredWidth)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
  vi.stubGlobal('ResizeObserver', class {
    disconnect = vi.fn()
    constructor(callback: () => void) { observers.push({ callback, disconnect: this.disconnect }) }
    observe() {}
  })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 1 })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('ECharts React lifecycle', () => {
  it('initializes SVG, resizes with the widget, and disposes every instance under StrictMode', () => {
    const view = render(<StrictMode><EChart option={first} description="Saving por squad" interactive/></StrictMode>)
    expect(mocks.init).toHaveBeenCalledTimes(2)
    expect(mocks.init.mock.calls[0][2]).toEqual({ renderer: 'svg' })
    expect(charts[0].dispose).toHaveBeenCalledOnce()
    act(() => observers[1].callback())
    expect(charts[1].resize).toHaveBeenCalledOnce()
    view.unmount()
    expect(charts[1].dispose).toHaveBeenCalledOnce()
    expect(observers.every(observer => observer.disconnect.mock.calls.length === 1)).toBe(true)
  })

  it('merges options without recreating the chart or resetting local zoom and legend state', () => {
    const view = render(<EChart option={first} description="Saving" interactive/>)
    const updated: DashboardChartOption = { series: [{ id: 'actual', type: 'bar', data: [200] }] }
    view.rerender(<EChart option={updated} description="Saving atualizado" interactive/>)
    expect(mocks.init).toHaveBeenCalledOnce()
    expect(charts[0].setOption).toHaveBeenLastCalledWith(updated, { replaceMerge: ['series'], lazyUpdate: false })
    expect(view.getByRole('img', { name: 'Saving atualizado' })).toBeInTheDocument()
  })

  it('filters using the data id, updates the handler, and blocks events during editing', () => {
    const oldPick = vi.fn(), currentPick = vi.fn()
    const view = render(<EChart option={first} description="Squads" interactive onPick={oldPick}/>)
    const click = charts[0].on.mock.calls[0][1] as (payload: unknown) => void
    click({ componentType: 'series', dataIndex: 9, data: { id: 'squad-a', name: 'Squad A', value: 100 } })
    expect(oldPick).toHaveBeenCalledWith('squad-a')
    view.rerender(<EChart option={first} description="Squads" interactive onPick={currentPick}/>)
    click({ componentType: 'series', data: { id: 'squad-b' } })
    expect(currentPick).toHaveBeenCalledWith('squad-b')
    view.rerender(<EChart option={first} description="Squads" interactive={false} onPick={currentPick}/>)
    click({ componentType: 'series', data: { id: 'squad-c' } })
    expect(currentPick).toHaveBeenCalledOnce()
    expect(view.getByRole('img', { name: 'Squads' })).toHaveAttribute('inert')
  })

  it('waits for a positive container size and then initializes with the latest data', () => {
    measuredWidth = 0
    const view = render(<EChart option={first} description="Saving" interactive/>)
    expect(mocks.init).not.toHaveBeenCalled()
    const updated: DashboardChartOption = { series: [{ type: 'bar', data: [300] }] }
    view.rerender(<EChart option={updated} description="Saving" interactive/>)
    measuredWidth = 600
    act(() => observers[0].callback())
    expect(charts[0].setOption).toHaveBeenCalledWith(updated)
  })
})
