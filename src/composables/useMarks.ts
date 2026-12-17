import { ref, watch, onUnmounted } from 'vue';

// 全局缓存标记状态，避免每次组件重新挂载都请求
// Map<CaseId_TableName, Map<RowId, Style>>
const globalMarkCache = new Map<string, Record<string, string>>();

export function useMarks(caseId: string | number, tableName: string) {
    const markMap = ref<Record<string, string>>({});
    const cacheKey = `${caseId}_${tableName}`;

    // 初始化时尝试从缓存读取
    if (globalMarkCache.has(cacheKey)) {
        markMap.value = { ...globalMarkCache.get(cacheKey)! };
    }

    /**
     * 获取所有标记
     * @param targetIds 可选，指定ID列表以优化查询
     */
    const fetchMarks = async (targetIds?: (string | number)[]) => {
        if (!caseId || !tableName) return;

        try {
            const res = await window.electronAPI.mark.getMap({
                caseId,
                targetTable: tableName,
                targetIds
            });

            if (res.success) {
                markMap.value = res.data || {};
                globalMarkCache.set(cacheKey, markMap.value);
            }
        } catch (e) {
            console.error('[useMarks] Fetch failed', e);
        }
    };

    /**
     * 切换标记状态 (支持多种颜色循环，或者指定颜色)
     * @param rowId 
     * @param style 如果为空，则清除
     */
    const setMark = async (rowId: string | number, style: string) => {
        const idStr = String(rowId);

        try {
            if (style) {
                const res = await window.electronAPI.mark.add({
                    caseId,
                    targetTable: tableName,
                    targetId: idStr,
                    style
                });
                if (res.success) {
                    markMap.value[idStr] = style;
                    // 更新缓存
                    const cache = globalMarkCache.get(cacheKey) || {};
                    cache[idStr] = style;
                    globalMarkCache.set(cacheKey, cache);
                }
            } else {
                // Remove
                const res = await window.electronAPI.mark.remove({
                    caseId,
                    targetTable: tableName,
                    targetId: idStr
                });
                if (res.success) {
                    delete markMap.value[idStr];
                    // 更新缓存
                    const cache = globalMarkCache.get(cacheKey);
                    if (cache) {
                        delete cache[idStr];
                    }
                }
            }
        } catch (e) {
            console.error('[useMarks] Set failed', e);
        }
    };

    /**
     * 清除标记
     */
    const clearMark = (rowId: string | number) => setMark(rowId, '');

    // 获取行样式 (供 ElTable row-style 使用)
    const getRowStyle = ({ row, rowIndex }: any) => {
        const id = row.id || row.row_index; // 优先使用 ID
        if (!id) return {};

        const style = markMap.value[String(id)];
        if (!style) return {};

        switch (style) {
            case 'red': return { backgroundColor: '#fef0f0', color: '#f56c6c' }; // 浅红背景 + 红色字
            case 'yellow': return { backgroundColor: '#fdf6ec', color: '#e6a23c' }; // 浅橙
            case 'green': return { backgroundColor: '#f0f9eb', color: '#67c23a' }; // 浅绿
            case 'blue': return { backgroundColor: '#ecf5ff', color: '#409eff' }; // 浅蓝
            case 'gray': return { backgroundColor: '#f4f4f5', color: '#909399' }; // 浅灰
            default: return {};
        }
    };

    // 监听 caseId 变化重新加载
    watch(() => caseId, () => fetchMarks(), { immediate: true });

    return {
        markMap,
        fetchMarks,
        setMark,
        clearMark,
        getRowStyle
    };
}
