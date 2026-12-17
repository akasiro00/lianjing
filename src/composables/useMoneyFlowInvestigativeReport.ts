import { computed, ref, type Ref } from 'vue'
import { exportPdfDocument } from '@/composables/report/pdfExport'
import { escapeHtml } from '@/components/common/virtualDataTableUtils'

type RunInvestigativeReportFn = () => Promise<{ success: boolean; data?: string }>

export function useMoneyFlowInvestigativeReport(
  targetAccount: Ref<string>,
  runInvestigativeReport: RunInvestigativeReportFn
) {
  const reportVisible = ref(false)
  const rawReport = ref('')

  // 报告正文含流水里的户名、摘要等外部数据，先整体转义再做 Markdown 替换，替换只引入固定标签
  const formattedReport = computed(() => {
    return escapeHtml(rawReport.value)
      .replace(/^# (.*$)/gim, '<h1>$1</h1>')
      .replace(/^## (.*$)/gim, '<h2>$1</h2>')
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/^&gt; (.*$)/gim, '<blockquote>$1</blockquote>')
      .replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>')
      .replace(/`(.*?)`/gim, '<code>$1</code>')
      .replace(/\n/g, '<br>')
  })

  const handleIntelligenceReport = async () => {
    const result = await runInvestigativeReport()
    if (result.success) {
      rawReport.value = result.data || ''
      reportVisible.value = true
    }
  }

  const exportPdfReport = async () => {
    const html = `
      <html>
        <head>
          <style>
            body { font-family: sans-serif; padding: 40px; }
            h1 { color: #333; text-align: center; }
            blockquote { background: #eee; padding: 10px; border-left: 5px solid #ccc; }
            table { border-collapse: collapse; width: 100%; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; }
          </style>
        </head>
        <body>${formattedReport.value}</body>
      </html>
    `
    await exportPdfDocument({
      html,
      fileName: `研判报告_${targetAccount.value}.pdf`,
      successMessage: 'PDF 报告导出成功',
    })
  }

  return {
    reportVisible,
    formattedReport,
    handleIntelligenceReport,
    exportPdfReport
  }
}
