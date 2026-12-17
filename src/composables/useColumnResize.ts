/**
 * @file useColumnResize.ts
 * @description 列宽调整和自动计算的组合式函数
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { nextTick, Ref } from 'vue'

export interface ColumnDef {
    key: string
    label: string
    width?: number
    minWidth?: number
    sortable?: boolean
    visible?: boolean
    flexGrow?: number
}

export function useColumnResize(localColumns: Ref<ColumnDef[]>) {

    const getTextWidth = (text: string, font: string = '14px sans-serif') => {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) return 0;
        context.font = font;
        return context.measureText(text).width;
    }

    const calculateSmartWidths = (data: any[]) => {
        if (!data || data.length === 0 || localColumns.value.length === 0) return;

        const sampleData = data.slice(0, 20); // 采样前 20 行

        localColumns.value.forEach(col => {
            let maxWidth = getTextWidth(col.label) + 40; // 标题宽度 + 内边距 + 排序图标

            sampleData.forEach((row: any) => {
                const val = String(row[col.key] ?? '');
                const width = getTextWidth(val) + 24; // 内容宽度 + 内边距
                if (width > maxWidth) maxWidth = width;
            });

            // 约束
            const min = col.minWidth || 100;
            const max = 400; // 最大自动宽度

            col.width = Math.max(min, Math.min(maxWidth, max));
        });
    }

    const handleColumnResize = (e: MouseEvent, col: ColumnDef) => {
        e.preventDefault()
        e.stopPropagation()

        const startX = e.pageX
        const startWidth = col.width || 150

        const onMouseMove = (moveEvent: MouseEvent) => {
            const currentX = moveEvent.pageX
            const diff = currentX - startX
            const newWidth = Math.max(col.minWidth || 50, startWidth + diff)
            col.width = newWidth

            // 强制更新以触发 V2 表格的响应性
            // 创建一个新的数组引用以确保计算属性重新评估
            localColumns.value = [...localColumns.value]
        }

        const onMouseUp = () => {
            document.removeEventListener('mousemove', onMouseMove)
            document.removeEventListener('mouseup', onMouseUp)
        }

        document.addEventListener('mousemove', onMouseMove)
        document.addEventListener('mouseup', onMouseUp)
    }

    return {
        calculateSmartWidths,
        handleColumnResize
    }
}
