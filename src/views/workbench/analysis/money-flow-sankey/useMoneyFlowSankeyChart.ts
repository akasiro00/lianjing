import { onUnmounted, ref, type Ref } from 'vue'
import * as echarts from 'echarts'
import type { ECharts } from 'echarts'

import { debounce } from '@/utils/timing'
import type { MoneyFlowLinkEvent } from '@/types/moneyFlow'
import { processMoneyFlowSankeyData } from '../utils/moneyFlowSankeyData'
import {
  bindMoneyFlowSankeyChartEvents,
  downloadSankeyImage,
  fixDraggedSankeyNodePosition,
  highlightMoneyFlowSankeyLink,
  sankeyImageOptions
} from './moneyFlowSankeyChartInteractions'
import { buildMoneyFlowSankeyOption } from './moneyFlowSankeyOptions'
import type {
  MoneyFlowChartData,
  MoneyFlowNode,
  MoneyFlowNodePosition,
  MoneyFlowSankeyChartType,
  MoneyFlowSankeyLink,
  MoneyFlowSankeyNode,
} from './types'

interface UseMoneyFlowSankeyChartOptions {
  chartRef: Ref<HTMLElement | null>
  chartType: Ref<MoneyFlowSankeyChartType>
  getData: () => MoneyFlowChartData | null
  onNodeClick: (node: MoneyFlowNode) => void
  onLinkClick: (params: MoneyFlowLinkEvent) => void
  onLinkContextMenu: (params: MoneyFlowLinkEvent) => void
  onExportError?: (error: unknown) => void
}

export function useMoneyFlowSankeyChart(options: UseMoneyFlowSankeyChartOptions) {
  let chartInstance: ECharts | null = null
  let resizeObserver: ResizeObserver | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  const currentNodes = ref<MoneyFlowSankeyNode[]>([])
  const currentLinks = ref<MoneyFlowSankeyLink[]>([])
  const nodePositions = ref(new Map<string, MoneyFlowNodePosition>())

  const clearRetryTimer = () => {
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  const resizeChart = debounce(() => {
    chartInstance?.resize()
  }, 300)

  const bindChartEvents = () => {
    bindMoneyFlowSankeyChartEvents({
      chartInstance,
      onNodeClick: options.onNodeClick,
      onLinkClick: options.onLinkClick,
      onLinkContextMenu: options.onLinkContextMenu,
      onMouseUp: (params) => fixDraggedSankeyNodePosition({
        chartInstance,
        chartType: options.chartType.value,
        currentNodes,
        nodePositions,
        params
      })
    })
  }

  const observeResize = (element: HTMLElement) => {
    resizeObserver?.disconnect()
    resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width <= 0 || entry.contentRect.height <= 0) continue
        if (!chartInstance) initChart()
        else resizeChart()
      }
    })
    resizeObserver.observe(element)
  }

  const ensureChart = () => {
    const element = options.chartRef.value
    if (!element) return false

    if (element.clientWidth === 0 || element.clientHeight === 0) {
      clearRetryTimer()
      retryTimer = setTimeout(initChart, 100)
      return false
    }

    if (!chartInstance) {
      chartInstance = echarts.getInstanceByDom(element) || echarts.init(element)
      bindChartEvents()
      observeResize(element)
    }

    clearRetryTimer()
    return true
  }

  const renderChart = () => {
    if (!ensureChart()) return

    const rawData = options.getData()
    if (!rawData) return

    try {
      const { nodes, links, categories } = processMoneyFlowSankeyData(rawData, options.chartType.value)
      currentNodes.value = nodes
      currentLinks.value = links

      chartInstance?.setOption(buildMoneyFlowSankeyOption({
        chartType: options.chartType.value,
        nodes,
        links,
        categories,
        nodePositions: nodePositions.value,
      }), true)
      chartInstance?.resize()
    } catch (error) {
      console.error('[MoneyFlowSankey] Render failed', error)
    }
  }

  function initChart() {
    if (!ensureChart()) return
    renderChart()
  }

  const highlightLink = (source: string, target: string) => {
    highlightMoneyFlowSankeyLink(chartInstance, currentLinks.value, source, target)
  }

  const getChartImage = () => chartInstance?.getDataURL(sankeyImageOptions) ?? null

  const exportImage = () => {
    try {
      downloadSankeyImage(chartInstance)
    } catch (error) {
      console.error('[MoneyFlowSankey] Export failed', error)
      options.onExportError?.(error)
    }
  }

  onUnmounted(() => {
    clearRetryTimer()
    resizeObserver?.disconnect()
    chartInstance?.dispose()
    chartInstance = null
  })

  return {
    initChart,
    renderChart,
    resizeChart,
    highlightLink,
    getChartImage,
    exportImage,
  }
}
