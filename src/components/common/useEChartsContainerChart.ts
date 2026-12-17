import { markRaw, nextTick, onMounted, onUnmounted, watch, type Ref } from 'vue'
import * as echarts from 'echarts'
import type { ECharts, EChartsOption } from 'echarts'

interface UseEChartsContainerChartOptions {
  chartRef: Ref<HTMLElement | null>
  options: Readonly<Ref<EChartsOption>>
  theme: Readonly<Ref<string>>
}

export function useEChartsContainerChart({
  chartRef,
  options,
  theme,
}: UseEChartsContainerChartOptions) {
  let chartInstance: ECharts | null = null

  const resize = () => {
    chartInstance?.resize()
  }

  const dispose = () => {
    chartInstance?.dispose()
    chartInstance = null
  }

  const initChart = (force = false) => {
    const element = chartRef.value
    if (!element) return

    if (chartInstance && !force) return

    dispose()
    chartInstance = markRaw(echarts.init(element, theme.value || undefined))
    chartInstance.setOption(options.value, true)
  }

  const renderOptions = () => {
    if (!chartInstance) {
      initChart()
      return
    }

    chartInstance.setOption(options.value, true)
  }

  onMounted(() => {
    window.addEventListener('resize', resize)
    initChart()
  })

  watch(options, renderOptions, { deep: true })

  watch(theme, () => {
    void nextTick(() => initChart(true))
  })

  onUnmounted(() => {
    window.removeEventListener('resize', resize)
    dispose()
  })

  return {
    initChart,
    renderOptions,
    resize,
    getInstance: () => chartInstance,
  }
}
