import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'

interface RunLocalBankAnalysisOptions {
  caseId: string | number | undefined
  cards: string[]
  loading: { value: boolean }
  failureMessage: string
  logLabel: string
  onRows: (rows: any[]) => void
  onError?: () => void
}

export function useLocalBankAnalysisRunner() {
  const runLocalBankAnalysis = async ({
    caseId,
    cards,
    loading,
    failureMessage,
    logLabel,
    onRows,
    onError
  }: RunLocalBankAnalysisOptions) => {
    if (!window.electronAPI?.data?.get) return

    loading.value = true
    try {
      const res = await window.electronAPI.data.get({
        caseId,
        dataType: 'bank',
        page: 1,
        pageSize: 100000,
        filters: { card_number: cards }
      })

      if (res?.success === false) {
        throw new Error(res.message || failureMessage)
      }

      const rows = Array.isArray(res?.data) ? res.data : []
      onRows(rows)

      if (res.total && rows.length < res.total) {
        ElMessage.warning(`当前仅分析前 ${rows.length} 条流水，实际共有 ${res.total} 条，建议缩小对象或银行卡范围`)
      }
    } catch (error: any) {
      logger.error(`[Analysis] ${logLabel} failed:`, error)
      ElMessage.error(error?.message || failureMessage)
      onError?.()
    } finally {
      loading.value = false
    }
  }

  return {
    runLocalBankAnalysis
  }
}
