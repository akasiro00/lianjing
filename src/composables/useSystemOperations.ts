/**
 * @file useSystemOperations.ts
 * @description 系统级操作组合式函数，如全文索引重建
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { ElMessage, ElMessageBox, ElLoading } from 'element-plus'

export function useSystemOperations() {

    const rebuildIndex = async (currentCaseId: number | null) => {
        if (!currentCaseId) {
            ElMessage.warning('请先选择案件');
            return;
        }

        try {
            await ElMessageBox.confirm(
                '此操作将重建当前案件所有数据的全文索引，可能会耗时较长（取决于数据量）。\n建议在所有数据导入完成后执行此操作。',
                '重建所有索引',
                {
                    confirmButtonText: '开始重建',
                    cancelButtonText: '取消',
                    type: 'warning'
                }
            );

            const loading = ElLoading.service({
                lock: true,
                text: '正在重建索引，请稍候...',
                background: 'rgba(0, 0, 0, 0.7)',
            });

            try {
                // 1. 获取所有数据类型
                const res = await window.electronAPI.config.getDataConfig();
                const config = (res && res.success) ? res.data : {};
                const dataTypes = Object.keys(config);
                let successCount = 0;

                // 2. 迭代并重建
                for (const type of dataTypes) {
                    loading.setText(`正在重建索引: ${config[type]?.label || type} ...`);
                    const res = await window.electronAPI.data.rebuildIndex(currentCaseId, type);
                    if (res && !res.success) throw new Error(res.message);
                    successCount++;
                }

                ElMessage.success(`重建完成，共处理 ${successCount} 个数据类型`);
            } catch (err: any) {
                console.error(err);
                ElMessage.error('重建索引失败: ' + err.message);
            } finally {
                loading.close();
            }

        } catch (e) {
            // 已取消
        }
    }

    return {
        rebuildIndex
    }
}
