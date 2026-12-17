/**
 * @file useIntelligenceReport.ts
 * @description 情报中心 — 关联分析报告 composable
 */

import { ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { generateGraphReport } from '@/utils/graphAnalysis'

export function useIntelligenceReport(
    graphData: Ref<{ nodes: any[]; edges: any[] }>,
) {
    const reportVisible = ref(true)
    const reportContent = ref('')

    const generateReport = () => {
        reportContent.value = generateGraphReport(graphData.value)
    }

    const copyReport = async () => {
        if (reportContent.value) {
            try {
                await navigator.clipboard.writeText(reportContent.value)
                ElMessage.success('报告已复制到剪贴板')
            } catch {
                ElMessage.error('复制失败')
            }
        }
    }

    return {
        reportVisible,
        reportContent,
        generateReport,
        copyReport,
    }
}
