import { computed, nextTick, ref, watch, type Ref } from 'vue'
import type { EChartsOption } from 'echarts'
import { useEChartsContainerChart } from '@/components/common/useEChartsContainerChart'
import { buildTimelineChartOption, type TimelineEvent } from './timelinePresentation'

export function useTimelineChart(
  viewMode: Ref<string>,
  events: Ref<TimelineEvent[]>
) {
  const chartRef = ref<HTMLElement | null>(null)
  const chartOptions = computed<EChartsOption>(() => buildTimelineChartOption(events.value) as EChartsOption)
  const chartTheme = computed(() => '')
  const { initChart, renderOptions } = useEChartsContainerChart({
    chartRef,
    options: chartOptions,
    theme: chartTheme,
  })

  watch([viewMode, events], () => {
    if (viewMode.value !== 'chart') return

    void nextTick(() => {
      initChart()
      renderOptions()
    })
  }, { deep: true })

  return {
    chartRef
  }
}
