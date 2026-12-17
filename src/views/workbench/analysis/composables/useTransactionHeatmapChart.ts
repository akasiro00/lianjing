import { nextTick, onMounted, onUnmounted, watch, type Ref } from 'vue'
import * as echarts from 'echarts'
import type { ECharts } from 'echarts'
import {
  buildTransactionHeatmapOption,
  type TransactionHeatmapMode,
  type TransactionHeatmapRow,
} from '../utils/transactionHeatmapChart'

interface UseTransactionHeatmapChartOptions {
  chartRef: Ref<HTMLElement | null>
  data: Readonly<Ref<TransactionHeatmapRow[] | null | undefined>>
  mode: Ref<TransactionHeatmapMode>
}

export function useTransactionHeatmapChart(options: UseTransactionHeatmapChartOptions) {
  let chartInstance: ECharts | null = null

  const handleResize = () => {
    chartInstance?.resize()
  }

  const initChart = () => {
    const element = options.chartRef.value
    if (!element) return null

    chartInstance = echarts.getInstanceByDom(element) || echarts.init(element)
    return chartInstance
  }

  const renderChart = () => {
    const chart = initChart()
    if (!chart) return

    const rows = options.data.value || []
    if (rows.length === 0) {
      chart.clear()
      return
    }

    chart.setOption(buildTransactionHeatmapOption(rows, options.mode.value), true)
  }

  const scheduleRender = () => {
    void nextTick(renderChart)
  }

  onMounted(() => {
    window.addEventListener('resize', handleResize)
    scheduleRender()
  })

  watch(
    () => [options.data.value, options.mode.value] as const,
    scheduleRender,
    { deep: true },
  )

  onUnmounted(() => {
    window.removeEventListener('resize', handleResize)
    chartInstance?.dispose()
    chartInstance = null
  })

  return {
    renderChart,
    resizeChart: handleResize,
  }
}
