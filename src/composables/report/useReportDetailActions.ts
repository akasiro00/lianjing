import { ref, type ComputedRef } from 'vue'
import { ElMessage } from 'element-plus'

import { logger } from '@/utils/logger'

interface UseReportDetailActionsOptions {
  caseId: ComputedRef<any>
}

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error || '未知错误')

export function useReportDetailActions(options: UseReportDetailActionsOptions) {
  const showDetailModal = ref(false)
  const detailedRowData = ref<any | null>(null)
  const relationshipModalVisible = ref(false)
  const currentRelationshipIdentity = ref('')
  const showFastPassModal = ref(false)
  const fastPassDetails = ref<any[]>([])
  const fastPassExportOptions = ref<Record<string, any>>({})

  const handleViewOriginal = async (row: any) => {
    if (!row._source_table || !row._source_id) return

    try {
      const res = await window.electronAPI.data.getRow(
        row._source_table,
        row._source_id,
        options.caseId.value,
      )

      if (res.success) {
        detailedRowData.value = res.data
        showDetailModal.value = true
      } else {
        ElMessage.error('无法获取详细数据: ' + res.message)
      }
    } catch (error) {
      logger.error(getErrorMessage(error))
      ElMessage.error('获取详情失败')
    }
  }

  const handleViewRelationship = (row: any) => {
    if (!row.name) return

    currentRelationshipIdentity.value = row.name
    relationshipModalVisible.value = true
  }

  const handleViewDetails = async (row: any) => {
    if (!row.card_number || !row.date) return

    try {
      const res = await window.electronAPI.analysis.getDailyTransactions({
        caseId: options.caseId.value,
        cardNumber: row.card_number,
        date: row.date,
      })

      if (res.success) {
        fastPassDetails.value = res.data || []
        showFastPassModal.value = true
        fastPassExportOptions.value = {
          caseId: options.caseId.value,
          dataType: 'bank',
          filters: {
            card_number: row.card_number,
            transaction_time: row.date,
          },
          orderBy: 'transaction_time',
          orderDir: 'asc',
        }
      } else {
        ElMessage.error('查询明细失败: ' + res.message)
      }
    } catch (error) {
      logger.error(getErrorMessage(error))
      ElMessage.error('查询出错')
    }
  }

  return {
    showDetailModal,
    detailedRowData,
    relationshipModalVisible,
    currentRelationshipIdentity,
    showFastPassModal,
    fastPassDetails,
    fastPassExportOptions,
    handleViewOriginal,
    handleViewRelationship,
    handleViewDetails,
  }
}
