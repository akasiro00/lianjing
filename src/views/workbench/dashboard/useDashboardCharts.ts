import { reactive } from 'vue'
import * as echarts from 'echarts'
import type { EChartsOption } from 'echarts'

import { proTheme } from '@/utils/echartsTheme'

let dashboardThemeRegistered = false

function ensureDashboardTheme() {
  if (dashboardThemeRegistered) return

  echarts.registerTheme('pro-theme', proTheme)
  dashboardThemeRegistered = true
}

export function useDashboardCharts() {
  ensureDashboardTheme()

  const trendOptions = reactive<EChartsOption>({
    tooltip: { trigger: 'axis' },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: '新增案件',
        type: 'line',
        smooth: true,
        data: [12, 18, 15, 25, 30, 28, 35, 40, 38, 45, 50, 55],
        areaStyle: { opacity: 0.2 },
        itemStyle: { color: '#1664FF' },
      },
      {
        name: '已结案',
        type: 'line',
        smooth: true,
        data: [5, 8, 10, 15, 20, 25, 22, 30, 35, 32, 40, 48],
        itemStyle: { color: '#00B578' },
      },
    ],
  })

  const pieOptions = reactive<EChartsOption>({
    tooltip: { trigger: 'item' },
    legend: { bottom: '5%', left: 'center' },
    series: [
      {
        name: '案件状态',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 10,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: { show: false, position: 'center' },
        emphasis: {
          label: { show: true, fontSize: 20, fontWeight: 'bold' },
        },
        labelLine: { show: false },
        data: [
          { value: 45, name: '初核' },
          { value: 28, name: '立案' },
          { value: 15, name: '留置' },
          { value: 12, name: '移送' },
        ],
      },
    ],
  })

  const barOptions = reactive<EChartsOption>({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category',
      data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: '话单分析',
        type: 'bar',
        stack: 'total',
        emphasis: { focus: 'series' },
        data: [120, 132, 101, 134, 90, 230, 210],
      },
      {
        name: '资金分析',
        type: 'bar',
        stack: 'total',
        emphasis: { focus: 'series' },
        data: [220, 182, 191, 234, 290, 330, 310],
      },
      {
        name: '出行分析',
        type: 'bar',
        stack: 'total',
        emphasis: { focus: 'series' },
        data: [150, 232, 201, 154, 190, 330, 410],
      },
    ],
  })

  return {
    trendOptions,
    pieOptions,
    barOptions,
  }
}
