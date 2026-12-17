/**
 * @file useTableSort.ts
 * @description 表格排序状态管理组合式函数
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { ref } from 'vue'
import { TableV2SortOrder } from 'element-plus'

export interface SortState {
    key: string
    order: TableV2SortOrder
}

export function useTableSort(emit: (event: 'sort-change', ...args: any[]) => void) {
    const sortBy = ref<SortState>({ key: '', order: TableV2SortOrder.ASC })

    const handleSort = ({ key, order }: { key: any, order: TableV2SortOrder }) => {
        sortBy.value = { key, order }
        emit('sort-change', { prop: key, order: order === TableV2SortOrder.ASC ? 'ascending' : 'descending' })
    }

    return {
        sortBy,
        handleSort
    }
}
