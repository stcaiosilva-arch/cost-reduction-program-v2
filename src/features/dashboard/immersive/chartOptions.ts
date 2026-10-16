import type { ComposeOption } from 'echarts/core'
import type { BarSeriesOption, LineSeriesOption } from 'echarts/charts'
import type { AriaComponentOption, DataZoomComponentOption, GridComponentOption, LegendComponentOption, TooltipComponentOption } from 'echarts/components'
import { formatBRL, formatPercent } from '../../../lib/utils/formatters'
import type { selectDashboard } from './model'

export type DashboardChartOption = ComposeOption<BarSeriesOption | LineSeriesOption | AriaComponentOption | DataZoomComponentOption | GridComponentOption | LegendComponentOption | TooltipComponentOption>
export interface ComparisonRow { id: string; name: string; [key: string]: unknown }
export interface ComparisonField { key: string; name: string; color: string }

const text = { color: '#657d92', fontFamily: 'Inter, system-ui, sans-serif', fontSize: 10 }
const colors = { actual: '#0879be', forecast: '#00a9b7', target: '#b79355' }
const axis = { axisLine: { show: false }, axisTick: { show: false }, axisLabel: text }
const legend = (editing: boolean) => ({ top: 0, left: 'center', icon: 'circle', itemWidth: 8, itemHeight: 8, itemGap: 14, textStyle: text, selectedMode: !editing })

export function monthlyOptions(rows: NonNullable<ReturnType<typeof selectDashboard>['series']>, description: string, editing: boolean): DashboardChartOption {
  return {
    animation: false,
    aria: { enabled: true, label: { description } },
    textStyle: text,
    grid: { top: 48, right: 18, bottom: 54, left: 12, containLabel: true },
    legend: legend(editing),
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, valueFormatter: value => value == null ? '—' : formatBRL(Number(value)), axisPointer: { type: 'shadow' } },
    xAxis: { ...axis, type: 'category', data: rows.map(row => row.month), axisLabel: { ...text, hideOverlap: true } },
    yAxis: { ...axis, type: 'value', axisLabel: { ...text, formatter: (value: number) => formatBRL(value, true) }, splitLine: { lineStyle: { color: '#e6edf4' } } },
    dataZoom: [
      { id: 'monthly-inside', type: 'inside', xAxisIndex: 0, disabled: editing, zoomOnMouseWheel: false, moveOnMouseWheel: false },
      { id: 'monthly-slider', type: 'slider', xAxisIndex: 0, bottom: 4, height: 16, showDetail: false, brushSelect: false, borderColor: '#dce5ef', fillerColor: '#0879be18', handleStyle: { color: colors.actual }, dataBackground: { lineStyle: { color: '#9bc4dc' }, areaStyle: { color: '#dcecf6' } } },
    ],
    series: [
      { id: 'actual', name: 'Realizado', type: 'bar', data: rows.map(row => row.actual), itemStyle: { color: colors.actual, borderRadius: [4, 4, 0, 0] }, barMaxWidth: 28, silent: editing },
      { id: 'forecast', name: 'Forecast', type: 'line', data: rows.map(row => row.forecast), showSymbol: false, lineStyle: { color: colors.forecast, width: 2.5 }, itemStyle: { color: colors.forecast }, silent: editing },
      { id: 'target', name: 'Meta do programa', type: 'line', data: rows.map(row => row.target), showSymbol: false, lineStyle: { color: colors.target, type: 'dashed', width: 1.5 }, itemStyle: { color: colors.target }, silent: editing },
    ],
  }
}

export function comparisonOptions(rows: ComparisonRow[], fields: ComparisonField[], description: string, editing: boolean, format: 'money' | 'percent' | 'count', clickable: boolean): DashboardChartOption {
  const valueFormatter = (value: unknown) => value == null ? '—' : format === 'percent' ? formatPercent(Number(value)) : format === 'count' ? String(value) : formatBRL(Number(value))
  return {
    animation: false,
    aria: { enabled: true, label: { description } },
    textStyle: text,
    grid: { top: fields.length > 1 ? 52 : 14, right: 22, left: 8, bottom: 12, containLabel: true },
    legend: fields.length > 1 ? legend(editing) : { show: false },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, valueFormatter, axisPointer: { type: 'shadow' } },
    xAxis: { ...axis, type: 'value', ...(format === 'percent' ? { max: 100 } : {}), ...(format === 'count' ? { minInterval: 1 } : {}), axisLabel: { ...text, hideOverlap: true, formatter: (value: number) => format === 'money' ? formatBRL(value, true) : format === 'percent' ? `${value}%` : String(value) }, splitLine: { lineStyle: { color: '#e6edf4' } } },
    yAxis: { ...axis, type: 'category', inverse: true, data: rows.map(row => row.name), axisLabel: { ...text, width: 100, overflow: 'truncate', interval: 0 } },
    series: fields.map(field => ({
      id: field.key, name: field.name, type: 'bar', barMaxWidth: 22,
      data: rows.map(row => ({ id: row.id, name: row.name, value: typeof row[field.key] === 'number' ? row[field.key] as number : null })),
      itemStyle: { color: field.color, borderRadius: [0, 4, 4, 0] },
      cursor: clickable && !editing ? 'pointer' : 'default', silent: editing,
    })),
  }
}
