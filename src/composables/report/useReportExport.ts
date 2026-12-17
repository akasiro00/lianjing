import { ref } from 'vue'
import { getFieldLabel } from '@/utils/fields'
import { buildAnalysisReportHtml } from './reportExportHtml'
import { exportPdfDocument } from './pdfExport'

export function useReportExport(props: any, stats: any) {
  const exporting = ref(false)

  const formatFieldLabel = (key: string) => {
    return getFieldLabel(null, key)
  }

  const exportReport = async () => {
    if (!props.currentReport) return

    exporting.value = true
    try {
      const report = props.currentReport
      const html = buildAnalysisReportHtml({
        report,
        stats: stats.value,
        formatFieldLabel,
      })
      const fileName = `${report.subjectName || '分析'}_智能研判报告.pdf`
      await exportPdfDocument({ html, fileName })
    } finally {
      exporting.value = false
    }
  }

  return {
    exporting,
    formatFieldLabel,
    exportReport,
  }
}
