import { useEffect, useRef } from 'react'
import Highcharts from 'highcharts/esm/highcharts.js'
import 'highcharts/esm/modules/exporting.js'
import 'highcharts/esm/modules/export-data.js'
import 'highcharts/esm/modules/offline-exporting.js'
import 'highcharts/esm/modules/accessibility.js'
import { highchartsMenuOverlay, type HighchartsMenuOverlay } from './highchartsMenu'

export function HighchartsCanvas({ options, editing, onTableChange }: {
  options: Highcharts.Options; editing: boolean; onTableChange: (visible: boolean) => void
}) {
  const element = useRef<HTMLDivElement>(null)
  const instance = useRef<Highcharts.Chart | null>(null)
  const menuOverlay = useRef<HighchartsMenuOverlay | null>(null)
  const latest = useRef({ options, onTableChange })

  useEffect(() => {
    latest.current = { options, onTableChange }
    const chart = instance.current
    menuOverlay.current?.hide()
    chart?.update(options, true, true, false)
    // Highcharts opens tables on render but does not hide an already open table when showTable becomes false.
    if (chart?.exporting && !options.exporting?.showTable) chart.exporting.hideData()
  }, [options, onTableChange])

  useEffect(() => {
    const container = element.current
    if (!container) return
    let frame = 0
    let removeEvents: (() => void)[] = []
    const overlay = highchartsMenuOverlay(container)
    menuOverlay.current = overlay
    const resize = () => {
      if (!container.clientWidth || !container.clientHeight) return
      if (!instance.current) {
        const chart = Highcharts.chart(container, latest.current.options)
        instance.current = chart
        const listeners = [
          Highcharts.addEvent(chart, 'afterViewData', () => latest.current.onTableChange(true)),
          Highcharts.addEvent(chart, 'afterHideData', () => latest.current.onTableChange(false)),
          Highcharts.addEvent(chart, 'exportMenuShown', overlay.show),
          Highcharts.addEvent(chart, 'exportMenuHidden', overlay.restore),
        ]
        removeEvents = listeners.map(remove => () => { remove() })
      } else instance.current.setSize(container.clientWidth, container.clientHeight, false)
    }
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(resize)
    })
    observer.observe(container)
    resize()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      overlay.destroy()
      menuOverlay.current = null
      removeEvents.forEach(remove => remove())
      instance.current?.destroy()
      instance.current = null
    }
  }, [])

  return <div className="immersive-highcharts-chart" ref={element} inert={editing} data-interactive={!editing}/>
}
