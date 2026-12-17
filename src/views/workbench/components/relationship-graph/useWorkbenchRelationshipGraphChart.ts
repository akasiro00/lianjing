import { onUnmounted, type Ref } from 'vue'
import * as echarts from 'echarts'
import type { ECharts, EChartsOption } from 'echarts'
import type { WorkbenchGraphNode } from './types'

interface UseWorkbenchRelationshipGraphChartOptions {
  chartRef: Ref<HTMLElement | null>
  buildOption: () => EChartsOption
  onNodeClick: (node: WorkbenchGraphNode) => void
  onNodeDoubleClick: (node: WorkbenchGraphNode) => void
  onNodeContextMenu?: (node: WorkbenchGraphNode) => void
}

export function useWorkbenchRelationshipGraphChart(options: UseWorkbenchRelationshipGraphChartOptions) {
  let chartInstance: ECharts | null = null
  let resizeObserver: ResizeObserver | null = null

  const updateChart = () => {
    if (!chartInstance) return
    chartInstance.setOption(options.buildOption())
  }

  const observeResize = (element: HTMLElement) => {
    resizeObserver?.disconnect()
    resizeObserver = new ResizeObserver(() => chartInstance?.resize())
    resizeObserver.observe(element)
  }

  const bindEvents = () => {
    if (!chartInstance) return

    chartInstance.off('click')
    chartInstance.off('dblclick')
    chartInstance.off('contextmenu')

    chartInstance.on('click', (params: any) => {
      if (params.dataType === 'node') {
        options.onNodeClick(params.data)
      }
    })

    chartInstance.on('dblclick', (params: any) => {
      if (params.dataType === 'node') {
        options.onNodeDoubleClick(params.data)
      }
    })

    chartInstance.on('contextmenu', (params: any) => {
      params.event?.stop?.()
      if (params.dataType === 'node') {
        options.onNodeContextMenu?.(params.data)
      }
    })
  }

  const initChart = () => {
    const element = options.chartRef.value
    if (!element) return

    chartInstance = echarts.getInstanceByDom(element) || echarts.init(element)
    bindEvents()
    updateChart()
    observeResize(element)
  }

  onUnmounted(() => {
    resizeObserver?.disconnect()
    chartInstance?.dispose()
    chartInstance = null
  })

  return {
    initChart,
    updateChart,
  }
}
