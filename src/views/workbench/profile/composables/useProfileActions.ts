import { computed, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { exportPdfDocument } from '@/composables/report/pdfExport'
import { getSingleQueryValue } from '@/utils/routeQuery'
import {
  buildProfileReportHtml,
  getProfileReportFileName,
} from '../utils/profileReportHtml'

interface UseProfileActionsOptions {
  currentProfile: Ref<any>
}

export function useProfileActions({ currentProfile }: UseProfileActionsOptions) {
  const route = useRoute()
  const caseId = computed(() => Number(getSingleQueryValue(route.query.caseId) || 0))

  const handleSearch = (keyword: string, loadProfiles: (keyword?: string) => Promise<void>) => {
    void loadProfiles(keyword)
  }

  const handleAnalysisFunds = () => {
    ElMessage.info('资金穿透分析功能开发中...')
  }

  const handleAnalysisRules = () => {
    ElMessage.info('实体提取规则配置功能开发中...')
  }

  const handleUnlinkAttribute = async (field: string, value: string) => {
    if (!currentProfile.value) return

    try {
      await ElMessageBox.confirm(`确定要移除 "${value}" 吗？移除后无法撤销。`, '警告', {
        type: 'warning',
        confirmButtonText: '移除',
        cancelButtonText: '取消',
      })

      if (!caseId.value) throw new Error('无法获取案件ID')

      const response: any = await window.electronAPI.profile.unlinkAttribute(
        caseId.value,
        currentProfile.value.id,
        field,
        value,
      )

      if (response.success) {
        ElMessage.success('移除成功')
        removeLocalAttributeValue(currentProfile.value, field, value)
        return
      }

      ElMessage.error(`移除失败: ${response.message || '未知错误'}`)
    } catch (error: any) {
      if (error === 'cancel' || error === 'close') return
      ElMessage.error(`操作失败: ${error?.message || String(error)}`)
    }
  }

  const handleExportReport = async () => {
    if (!currentProfile.value) return

    try {
      const html = buildProfileReportHtml(currentProfile.value)
      const fileName = getProfileReportFileName(currentProfile.value)
      await exportPdfDocument({ html, fileName, successMessage: '导出成功' })
    } catch (error) {
      ElMessage.error('导出异常')
    }
  }

  return {
    handleSearch,
    handleAnalysisFunds,
    handleAnalysisRules,
    handleUnlinkAttribute,
    handleExportReport,
  }
}

function removeLocalAttributeValue(profile: any, field: string, value: string) {
  const values = profile[field]
  if (!Array.isArray(values)) return

  const index = values.indexOf(value)
  if (index > -1) values.splice(index, 1)
}
