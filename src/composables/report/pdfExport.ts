import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'

interface ExportPdfDocumentOptions {
  html: string
  fileName: string
  successMessage?: string
  failurePrefix?: string
  errorPrefix?: string
}

export async function exportPdfDocument({
  html,
  fileName,
  successMessage = '报告导出成功',
  failurePrefix = '导出失败',
  errorPrefix = '导出异常',
}: ExportPdfDocumentOptions): Promise<boolean> {
  try {
    const result = await window.electronAPI.analysis.exportPdf(html, fileName)

    if (result?.success) {
      ElMessage.success(result.path ? `${successMessage}: ${result.path}` : successMessage)
      return true
    }

    if (result?.message !== 'Cancelled') {
      ElMessage.error(`${failurePrefix}: ${result?.message || '未知错误'}`)
    }
    return false
  } catch (error: any) {
    logger.error(error)
    ElMessage.error(`${errorPrefix}: ${error?.message || String(error)}`)
    return false
  }
}
