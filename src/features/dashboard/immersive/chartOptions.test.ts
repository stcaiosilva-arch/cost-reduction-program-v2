import { describe, expect, it } from 'vitest'
import { comparisonOptions, monthlyOptions } from './chartOptions'

describe('dashboard ECharts options', () => {
  it('keeps monthly actual, forecast and target distinct, enabling local zoom without resetting its range', () => {
    const option = monthlyOptions([{ month: 'Jan', actual: 20, forecast: 30, target: 40 }], 'Evolução mensal', false)
    expect(option.series).toMatchObject([{ id: 'actual', data: [20] }, { id: 'forecast', data: [30] }, { id: 'target', data: [40] }])
    expect(option.dataZoom).toMatchObject([{ type: 'inside', disabled: false }, { type: 'slider' }])
    expect(JSON.stringify(option.dataZoom)).not.toContain('"start"')
    expect(option.legend).toMatchObject({ selectedMode: true })
    expect(option.tooltip).toMatchObject({ renderMode: 'richText', confine: true })
  })

  it('disables legend selection and series clicks during layout editing', () => {
    const option = monthlyOptions([], 'Evolução mensal', true)
    expect(option.legend).toMatchObject({ selectedMode: false })
    expect(option.dataZoom).toMatchObject([{ disabled: true }, {}])
    expect(option.series).toMatchObject([{ silent: true }, { silent: true }, { silent: true }])
  })

  it('preserves record ids and unavailable percentages rather than presenting missing values as zero', () => {
    const option = comparisonOptions([{ id: 's1', name: 'Squad 1', approval: null }], [{ key: 'approval', name: 'Aprovação', color: '#0879be' }], 'Taxa de aprovação', false, 'percent', true)
    expect(option.series).toMatchObject([{ data: [{ id: 's1', name: 'Squad 1', value: null }], cursor: 'pointer' }])
    expect(option.xAxis).toMatchObject({ max: 100 })
    const counts = comparisonOptions([{ id: 'LI1', name: 'Brainstorm', count: 7 }], [{ key: 'count', name: 'Ideias', color: '#0879be' }], 'Estágios', false, 'count', false)
    expect(counts.xAxis).toMatchObject({ minInterval: 1 })
  })
})
