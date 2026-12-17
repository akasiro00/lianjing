/**
 * @file useAnalysisPlugins.ts
 * @description 智能分析中心 — 插件管理与批量分析 composable
 */

import { ref, reactive, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'

export function useAnalysisPlugins(
    caseId: Ref<string | number | undefined>,
    allSubjects: Ref<any[]>,
    selectedSubjectIds: Ref<any[]>
) {
    const allOperators = ref<any[]>([])
    const selectedAlgorithms = ref<string[]>([])
    const currentParams = reactive<Record<string, any>>({})
    const analyzing = ref(false)
    const showAnalysisConfig = ref(false)

    const progress = ref({
        jobId: '',
        percentage: 0,
        message: '准备开始...',
        currentPlugin: '',
        completed: 0,
        total: 0,
        speed: 0,
        eta: 0,
        cancelling: false,
    })

    const refreshPlugins = async () => {
        if (window.electronAPI) {
            const res = await window.electronAPI.analysis.getOperators()
            allOperators.value = (res && res.success) ? (res.data || []) : []
        }
    }

    const toggleAnalysisMode = () => {
        showAnalysisConfig.value = !showAnalysisConfig.value
    }

    const updateParam = (pluginId: string, params: any) => {
        currentParams[pluginId] = params
    }

    const formatTime = (seconds: number) => {
        if (!seconds) return '--'
        if (seconds < 60) return `${seconds}秒`
        const mins = Math.floor(seconds / 60)
        const secs = seconds % 60
        return `${mins}分${secs}秒`
    }

    const runBatchAnalysis = async () => {
        analyzing.value = true
        progress.value = {
            jobId: '',
            percentage: 0, message: '正在提交分析算子...', currentPlugin: '',
            completed: 0, total: 100, speed: 0, eta: 0,
            cancelling: false
        }

        try {
            if (selectedAlgorithms.value.length === 0) {
                ElMessage.warning('请选择要运行的算子')
                analyzing.value = false
                return
            }
            if (!caseId.value) {
                ElMessage.warning('请先选择案件')
                analyzing.value = false
                return
            }

            if (selectedAlgorithms.value.length !== 1) {
                ElMessage.warning('每次只能运行一个算法')
                analyzing.value = false
                return
            }
            progress.value.percentage = 100
            progress.value.message = '请打开所选算法查看临时结果'
            analyzing.value = false;
        } catch (e: any) {
            logger.error(e)
            ElMessage.error('执行算子失败: ' + e.message)
            analyzing.value = false
        }
    }

    const cancelAnalysisJob = async () => {
        progress.value.cancelling = false
        analyzing.value = false
    }

    return {
        allPlugins: allOperators,
        selectedAlgorithms,
        currentParams,
        analyzing,
        showAnalysisConfig,
        progress,
        refreshPlugins,
        toggleAnalysisMode,
        updateParam,
        formatTime,
        runBatchAnalysis,
        cancelAnalysisJob
    }
}
