/**
 * @file useMoneyFlowFilters.ts
 * @description 资金穿透分析 — 筛选器状态管理 composable
 */

import { ref } from 'vue'

export function useMoneyFlowFilters() {
    const filterAmountOp = ref('>')
    const filterAmountVal = ref<number | undefined>(undefined)
    const filterOppMode = ref('include')
    const filterOppKeywords = ref('')

    const resetFilters = () => {
        filterAmountOp.value = '>'
        filterAmountVal.value = undefined
        filterOppMode.value = 'include'
        filterOppKeywords.value = ''
    }

    /**
     * 构建筛选器对象（供 IPC 调用使用）
     */
    const buildFilters = () => {
        const filters: any = {}
        if (filterAmountVal.value !== undefined) {
            filters.amount = { op: filterAmountOp.value, value: filterAmountVal.value }
        }
        if (filterOppKeywords.value) {
            const keywords = filterOppKeywords.value.split(/[,，]/).map(k => k.trim()).filter(k => k)
            if (keywords.length > 0) {
                filters.opponent = { mode: filterOppMode.value, keywords }
            }
        }
        return filters
    }

    return {
        filterAmountOp,
        filterAmountVal,
        filterOppMode,
        filterOppKeywords,
        resetFilters,
        buildFilters,
    }
}
