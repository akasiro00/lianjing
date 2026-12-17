/**
 * @file useAnalysisReport.ts
 * @description 智能分析中心 — 报告管理 composable
 *
 * 包含：报告加载、历史记录、单次重运行、删除
 */

import { ref, computed, watch, type Ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { logger } from '@/utils/logger'

export function useAnalysisReport(
    caseId: Ref<string | number | undefined>,
    activeView: Ref<string>,
    selectedSubjectIds: Ref<any[]>,
    allPlugins: Ref<any[]>,
    allSubjects: Ref<any[]>,
    currentParams: Record<string, any>,
    analyzing: Ref<boolean>,
) {
    const currentReport = ref<any>(null)
    const historyList = ref<any[]>([])

    const completedCount = computed(() => 0)
    const totalCount = computed(() => 0)

    // ── 历史记录 ────────────────────────

    const fetchHistory = async () => {
        if (!caseId.value) {
            historyList.value = []
            return
        }

        if (activeView.value && activeView.value !== 'overview') {
            try {
                const targetSubjectId = selectedSubjectIds.value.length === 1 ? selectedSubjectIds.value[0] : null
                const res = await window.electronAPI.analysis.getReportList(caseId.value, activeView.value, targetSubjectId)
                historyList.value = res.success ? (res.data || []) : []
            } catch (e) {
                console.error('Failed to fetch history', e)
            }
        } else {
            historyList.value = []
        }
    }

    watch(activeView, fetchHistory)
    watch(selectedSubjectIds, fetchHistory, { deep: true })

    const handleLoadHistory = async (reportId: string) => {
        if (!caseId.value) return

        const res = await window.electronAPI.analysis.loadReport(caseId.value, reportId)
        // Unwrap response
        const reportData = (res && res.success) ? res.data : null

        if (reportData?.results?.length > 0) {
            if (!currentReport.value) currentReport.value = { results: [] }
            if (!Array.isArray(currentReport.value.results)) currentReport.value.results = []

            const newResult = reportData.results[0]
            const idx = currentReport.value.results.findIndex((r: any) => r.pluginId === newResult.pluginId)
            if (idx !== -1) currentReport.value.results[idx] = newResult
            else currentReport.value.results.push(newResult)
            currentReport.value = { ...currentReport.value }
        }
    }

    // ── 报告加载 ────────────────────────

    const tryLoadReport = async (autoCreate = false) => {
        if (!caseId.value) {
            currentReport.value = { results: [] }
            return false
        }

        const targetSubjectId = selectedSubjectIds.value.length === 1 ? selectedSubjectIds.value[0] : null
        const res = await window.electronAPI.analysis.loadReport(caseId.value, null, targetSubjectId)

        if (res?.success && res.data) {
            const report = res.data
            if (!report.results || !Array.isArray(report.results)) report.results = []
            currentReport.value = report
            return true
        } else {
            currentReport.value = { results: [] }
            return false
        }
    }

    // ── 单次运行 ────────────────────────

    const runSingle = async (pid: string) => {
        void pid
        analyzing.value = false
        ElMessage.warning('算法结果仅临时生成，请从智能分析中心打开算法重新分析')
    }

    // ── 删除报告 ────────────────────────

    const handleDeleteReport = async (result: any) => {
        if (!caseId.value) return
        if (!result.reportId) return
        try {
            await ElMessageBox.confirm(`确定要删除 "${result.pluginName}" 的分析结果吗？`, '删除确认', {
                type: 'warning',
            })
        } catch {
            return
        }

        try {
            const res = await window.electronAPI.analysis.deleteReport(caseId.value, result.reportId)
            if (res && res.success) await tryLoadReport()
            else ElMessage.error('删除失败')
        } catch (e: any) {
            console.error(e)
            ElMessage.error('删除出错: ' + e.message)
        }
    }

    return {
        currentReport,
        historyList,
        completedCount,
        totalCount,
        fetchHistory,
        handleLoadHistory,
        tryLoadReport,
        runSingle,
        handleDeleteReport,
    }
}
