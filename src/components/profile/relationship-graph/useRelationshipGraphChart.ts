import { onUnmounted, type Ref } from 'vue'
import * as echarts from 'echarts'
import type { ECharts, EChartsOption } from 'echarts'
import type { RelationshipNode } from './types'

interface UseRelationshipGraphChartOptions {
  containerRef: Ref<HTMLElement | null>
  buildOption: () => EChartsOption
  onNodeClick: (node: RelationshipNode) => void
}

export function useRelationshipGraphChart(options: UseRelationshipGraphChartOptions) {
  let chartInstance: ECharts | null = null
  let resizeObserver: ResizeObserver | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  const updateChart = () => {
    if (!chartInstance) return
    chartInstance.setOption(options.buildOption())
  }

  const observeResize = (element: HTMLElement) => {
    resizeObserver?.disconnect()
    resizeObserver = new ResizeObserver(() => {
      chartInstance?.resize()
    })
    resizeObserver.observe(element)
  }

  const initChart = () => {
    const element = options.containerRef.value
    if (!element) return

    if (element.clientWidth === 0 || element.clientHeight === 0) {
      retryTimer = setTimeout(initChart, 50)
      return
    }

    chartInstance = echarts.getInstanceByDom(element) || echarts.init(element)
    chartInstance.off('click')
    chartInstance.on('click', (params: any) => {
      if (params.dataType === 'node') {
        options.onNodeClick(params.data)
      }
    })

    updateChart()
    observeResize(element)
  }

  const getChartImage = () => {
    if (!chartInstance) return ''

    return chartInstance.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: '#fff',
    })
  }

  onUnmounted(() => {
    if (retryTimer) {
      clearTimeout(retryTimer)
    }
    resizeObserver?.disconnect()
    chartInstance?.dispose()
    chartInstance = null
  })

  return {
    initChart,
    updateChart,
    getChartImage,
  }
}
