import { ref, computed } from 'vue'
import { getFieldLabel } from '@/utils/fields'

export function useReportChart(currentDetailResult: any) {
    const showChart = ref(false)
    const chartOnly = ref(false)

    const formatFieldLabel = (key: string) => {
        return getFieldLabel(null, key)
    }

    const canShowChart = computed(() => {
        return !!chartOptions.value
    })

    const toggleChartView = () => {
        showChart.value = !showChart.value
    }

    const chartOptions = computed(() => {
        const data = currentDetailResult.value?.data
        if (!data || !Array.isArray(data) || data.length === 0) return null

        const ObjectKeys = Object.keys(data[0] || {})
        const categoryField = ObjectKeys.find((k: string) => ['type', 'category', 'status', 'transaction_type', 'risk_label'].includes(k))

        if (categoryField) {
            const counts: Record<string, number> = {}
            data.forEach((item: any) => {
                const label = item[categoryField] || 'Unknown'
                counts[label] = (counts[label] || 0) + 1
            })

            return {
                title: { text: `分布分析: ${formatFieldLabel(categoryField)}`, left: 'center' },
                tooltip: { trigger: 'item' },
                legend: { orient: 'vertical', left: 'left' },
                series: [
                    {
                        name: formatFieldLabel(categoryField),
                        type: 'pie',
                        radius: '50%',
                        data: Object.entries(counts).map(([name, value]) => ({ name, value })),
                        emphasis: {
                            itemStyle: {
                                shadowBlur: 10,
                                shadowOffsetX: 0,
                                shadowColor: 'rgba(0, 0, 0, 0.5)'
                            }
                        }
                    }
                ]
            }
        }

        const dateField = ObjectKeys.find((k: string) => ['date', 'time', 'created_at', 'transaction_time'].includes(k))
        const valueField = ObjectKeys.find((k: string) => ['amount', 'value', 'money', 'score'].includes(k))

        if (dateField && valueField) {
            const sorted = [...data].sort((a: any, b: any) => (a[dateField] > b[dateField] ? 1 : -1))

            return {
                title: { text: '趋势分析', left: 'center' },
                tooltip: { trigger: 'axis' },
                xAxis: {
                    type: 'category',
                    data: sorted.map((item: any) => item[dateField])
                },
                yAxis: {
                    type: 'value'
                },
                series: [
                    {
                        data: sorted.map((item: any) => item[valueField]),
                        type: 'line',
                        smooth: true
                    }
                ]
            }
        }

        return null
    })

    return {
        showChart,
        chartOnly,
        canShowChart,
        toggleChartView,
        chartOptions
    }
}
