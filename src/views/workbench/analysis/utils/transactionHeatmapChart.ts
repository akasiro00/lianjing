import type { EChartsOption } from 'echarts'

export type TransactionHeatmapMode = 'amount' | 'count'

export interface TransactionHeatmapRow {
  date: string
  amountIn: number
  amountOut: number
  countIn: number
  countOut: number
}

const INCOME_COLOR = '#2f9e73'
const EXPENSE_COLOR = '#d94f45'

const formatMetricValue = (value: unknown, mode: TransactionHeatmapMode) => {
  const numericValue = Number(value || 0)
  if (mode === 'count') return `${numericValue.toLocaleString('zh-CN')} 笔`
  return numericValue.toLocaleString('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function buildTransactionHeatmapOption(
  rows: TransactionHeatmapRow[],
  mode: TransactionHeatmapMode,
): EChartsOption {
  const dates = rows.map(row => row.date)
  const incomeData = rows.map(row => (mode === 'amount' ? row.amountIn : row.countIn))
  const expenseData = rows.map(row => (mode === 'amount' ? row.amountOut : row.countOut))

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: value => formatMetricValue(value, mode),
    },
    legend: {
      data: ['流入', '流出'],
      bottom: 0,
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '18%',
      top: '12%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: '#9aa4b2' } },
      axisLabel: { color: '#687385' },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#687385' },
      splitLine: { lineStyle: { type: 'dashed', color: '#dfe7ef' } },
    },
    dataZoom: [
      {
        type: 'slider',
        show: rows.length > 12,
        height: 18,
        bottom: 28,
        start: 0,
        end: 100,
      },
      { type: 'inside' },
    ],
    series: [
      {
        name: '流入',
        type: 'bar',
        stack: 'total',
        emphasis: { focus: 'series' },
        data: incomeData,
        itemStyle: { color: INCOME_COLOR },
        barMaxWidth: 30,
      },
      {
        name: '流出',
        type: 'bar',
        stack: 'total',
        emphasis: { focus: 'series' },
        data: expenseData,
        itemStyle: { color: EXPENSE_COLOR },
        barMaxWidth: 30,
      },
    ],
  }
}
