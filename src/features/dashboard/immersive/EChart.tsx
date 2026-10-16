import { useEffect, useRef } from 'react'
import { init, use as registerECharts, type EChartsType } from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { AriaComponent, DataZoomComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { DashboardChartOption } from './chartOptions'

registerECharts([BarChart, LineChart, AriaComponent, DataZoomComponent, GridComponent, LegendComponent, TooltipComponent, SVGRenderer])

interface EChartProps {
  option: DashboardChartOption
  description: string
  interactive: boolean
  onPick?: (id: string) => void
}

/** The chart instance survives prop updates, preserving its local zoom and legend selection. */
export function EChart({ option, description, interactive, onPick }: EChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const instance = useRef<EChartsType | null>(null)
  const latest = useRef({ option, interactive, onPick })

  useEffect(() => {
    latest.current = { option, interactive, onPick }
    instance.current?.setOption(option, { replaceMerge: ['series'], lazyUpdate: false })
  }, [option, interactive, onPick])

  useEffect(() => {
    const element = container.current
    if (!element) return
    let frame = 0
    const resize = () => {
      if (!element.clientWidth || !element.clientHeight) return
      if (!instance.current) {
        const chart = init(element, undefined, { renderer: 'svg' })
        instance.current = chart
        chart.setOption(latest.current.option)
        chart.on('click', params => {
          if (!latest.current.interactive || params.componentType !== 'series') return
          const data = params.data
          if (data && typeof data === 'object' && 'id' in data && typeof data.id === 'string') latest.current.onPick?.(data.id)
        })
      } else instance.current.resize()
    }
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(resize)
    })
    observer.observe(element)
    resize()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      instance.current?.dispose()
      instance.current = null
    }
  }, [])

  return <div ref={container} className="immersive-chart" role="img" aria-label={description} data-interactive={interactive} inert={!interactive}/>
}
