/**
 * @file useMoneyFlowDetails.ts
 * @description 资金穿透分析 — 交易明细对话框逻辑 composable
 */

import { ref, computed, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import type { MoneyFlowChartData, MoneyFlowLink, MoneyFlowLinkEvent, MoneyFlowNode } from '@/types/moneyFlow'

export function useMoneyFlowDetails(
    currentCaseId: { value: number },
    chartData: Ref<MoneyFlowChartData | null>,
    getDisplayName: (id: string) => string,
    buildFilters: () => any,
    sankeyRef: Ref<any>,
) {
    const detailsVisible = ref(false)
    const detailsLoading = ref(false)
    const detailsData = ref<any[]>([])
    const allFlowsVisible = ref(false)

    // ── 全部流向 computed ───────────────

    const allFlows = computed(() => {
        if (!chartData.value?.links) return []
        return [...chartData.value.links]
            .sort((a, b) => b.value - a.value)
            .map(l => ({
                source: l.source,
                target: l.target,
                sourceName: getDisplayName(l.source),
                targetName: getDisplayName(l.target),
                value: l.value,
            }))
    })

    // ── 交易明细方法 ────────────────────

    const handleLinkContext = async (params: MoneyFlowLinkEvent) => {
        detailsVisible.value = true
        detailsLoading.value = true
        detailsData.value = []

        try {
            const filters = buildFilters()
            const cleanSource = params.source.replace(' (回流)', '')
            const cleanTarget = params.target.replace(' (回流)', '')

            const result = await window.electronAPI.money.getFlowDetails({
                caseId: currentCaseId.value,
                source: cleanSource,
                target: cleanTarget,
                filters,
            })

            if (result.success) {
                detailsData.value = result.data || []
            } else {
                ElMessage.error('获取明细失败')
            }
        } catch (e) {
            logger.error('Failed to fetch details', e)
            ElMessage.error('获取明细出错')
        } finally {
            detailsLoading.value = false
        }
    }

    const handleLinkClick = (params: MoneyFlowLinkEvent) => {
        handleLinkContext(params)
    }

    const handleFlowClick = (item: MoneyFlowLink) => {
        handleLinkContext({
            source: item.source,
            target: item.target,
            event: null as any,
        })

        if (sankeyRef.value) {
            sankeyRef.value.highlightLink(item.source, item.target)
        }
    }

    const handleNodeClick = (node: MoneyFlowNode) => {
        if (node.name && node.name.startsWith('Others_')) {
            if (chartData.value?.links) {
                const link = chartData.value.links.find(l => l.source === node.name || l.target === node.name)
                if (link) {
                    handleLinkContext({
                        source: link.source,
                        target: link.target,
                        event: null as any,
                    })
                }
            }
        } else {
            logger.info('Node clicked:', node)
        }
    }

    const handleDetailsSort = ({ prop, order }: { prop: string; order: string }) => {
        const key = prop
        if (!key || !order) return
        const isAsc = order === 'ascending'

        detailsData.value = [...detailsData.value].sort((a, b) => {
            const valA = a[key]
            const valB = b[key]
            if (valA === valB) return 0

            const numA = Number(valA)
            const numB = Number(valB)
            if (!isNaN(numA) && !isNaN(numB) && valA !== '' && valB !== '') {
                return isAsc ? numA - numB : numB - numA
            }

            return isAsc
                ? String(valA || '').localeCompare(String(valB || ''))
                : String(valB || '').localeCompare(String(valA || ''))
        })
    }

    return {
        detailsVisible,
        detailsLoading,
        detailsData,
        allFlowsVisible,
        allFlows,
        handleLinkContext,
        handleLinkClick,
        handleFlowClick,
        handleNodeClick,
        handleDetailsSort,
    }
}
