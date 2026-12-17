import { generateGraphReport } from '@/utils/graphAnalysis'

interface ReportExportStats {
  danger: number
  warning: number
  total: number
}

interface BuildAnalysisReportHtmlOptions {
  report: Record<string, any>
  stats: ReportExportStats
  formatFieldLabel: (key: string) => string
}

const escapeHtml = (value: unknown) => {
  return String(value ?? '-')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const safe = (value: unknown) => {
  return value === undefined || value === null ? '-' : String(value)
}

const normalizeResultData = (data: any) => {
  if (!Array.isArray(data) || data.length !== 1 || typeof data[0] !== 'object') return data

  const item = data[0]
  if (item.nodes && Array.isArray(item.nodes) && item.nodes.length > 0 && !(item.highlights && item.highlights.length > 0)) {
    return item
  }
  if (item.highlights && Array.isArray(item.highlights)) return item.highlights
  if (item.nodes && Array.isArray(item.nodes)) return item.nodes
  return data
}

const buildArraySummaryHtml = (data: any[]) => {
  let html = `<div class="summary-text" style="line-height:1.6; color:#333;">`
  html += `共检测到 <strong>${data.length}</strong> 条相关记录。`

  if (data.length > 0) {
    const first = data[0]
    const keys = Object.keys(first)

    if (keys.includes('amount')) {
      const totalAmount = data.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0)
      const maxItem = data.reduce((prev, current) => (Number(prev.amount) > Number(current.amount)) ? prev : current)
      html += ` 涉案总金额: <strong>${totalAmount.toFixed(2)}</strong> 元。`
      html += ` 最大单笔金额为 <strong>${escapeHtml(maxItem.amount)}</strong> 元`
      if (maxItem.transaction_time || maxItem.date) {
        const time = maxItem.transaction_time || maxItem.date
        html += ` (发生在 ${escapeHtml(new Date(time).toLocaleString())})`
      }
      html += `。`
    }

    const timeKey = keys.find(key => key.includes('time') || key.includes('date'))
    if (timeKey) {
      const times = data.map(row => new Date(row[timeKey]).getTime()).filter(time => !Number.isNaN(time))
      if (times.length > 0) {
        const min = new Date(Math.min(...times)).toLocaleString()
        const max = new Date(Math.max(...times)).toLocaleString()
        html += ` 时间跨度从 ${escapeHtml(min)} 至 ${escapeHtml(max)}。`
      }
    }
  }

  return `${html}</div>`
}

const buildArrayTableHtml = (
  data: any[],
  formatFieldLabel: (key: string) => string,
) => {
  if (data.length === 0) return ''

  const keys = Object.keys(data[0]).filter(key => !key.startsWith('_') && key !== 'id')
  const visibleKeys = keys.slice(0, 8)

  let html = '<table><thead><tr>'
  visibleKeys.forEach(key => {
    html += `<th>${escapeHtml(formatFieldLabel(key))}</th>`
  })
  html += '</tr></thead><tbody>'

  data.slice(0, 50).forEach(row => {
    html += '<tr>'
    visibleKeys.forEach(key => {
      let value = safe(row[key])
      if (key.includes('time') || key.includes('date')) value = value.replace('T', ' ').split('.')[0]
      html += `<td>${escapeHtml(value)}</td>`
    })
    html += '</tr>'
  })

  html += '</tbody></table>'
  if (data.length > 50) {
    html += '<div style="text-align:center; font-size:12px; color:#999; margin-top:5px;">(仅展示前 50 条，都在 EXCEL 导出中可见)</div>'
  }
  return html
}

const buildStructuredGraphReportHtml = (data: any) => {
  const reportText = generateGraphReport({ nodes: data.nodes, edges: data.edges || data.links })
  return reportText.split('\n').map(rawLine => {
    const line = rawLine.trim()
    if (line.startsWith('## ')) return `<h3>${escapeHtml(line.replace('## ', ''))}</h3>`
    if (line.startsWith('### ')) return `<h4>${escapeHtml(line.replace('### ', ''))}</h4>`
    if (line.startsWith('- ')) return `<li>${escapeHtml(line.replace('- ', ''))}</li>`
    if (/^\d+\./.test(line)) return `<li>${escapeHtml(line)}</li>`
    if (line === '') return '<br/>'
    return `<p>${escapeHtml(line)}</p>`
  }).join('')
}

const buildResultSectionHtml = (
  result: Record<string, any>,
  formatFieldLabel: (key: string) => string,
) => {
  const data = normalizeResultData(result.data)
  let html = '<div class="section">'
  html += `<div class="section-title">${escapeHtml(result.pluginName)}</div>`

  if (Array.isArray(data)) {
    html += buildArraySummaryHtml(data)
    html += buildArrayTableHtml(data, formatFieldLabel)
  } else if (data && data.nodes) {
    const edgeCount = data.links ? data.links.length : (data.edges ? data.edges.length : 0)
    html += `<div class="summary-text" style="color:#333; line-height:1.6;">${buildStructuredGraphReportHtml(data)}</div>`
    html += `<div style="font-size:12px; color:#999; margin-top:10px; border-top:1px dashed #eee; padding-top:5px;">图谱统计：包含 ${data.nodes.length} 个节点，${edgeCount} 条关联。</div>`
  } else {
    const serialized = JSON.stringify(data, null, 2) || ''
    html += '<div class="summary-text">检测到异常记录。</div>'
    html += `<pre style="background:#f4f4f5; padding:10px; border-radius:4px; font-size:12px;">${escapeHtml(serialized.slice(0, 500))}...</pre>`
  }

  return `${html}</div>`
}

const reportStyles = `
  body { font-family: 'SimSun', 'Songti SC', sans-serif; padding: 40px; color: #333; }
  h1 { text-align: center; border-bottom: 2px solid #ddd; padding-bottom: 20px; margin-bottom: 30px; }
  .meta { text-align: right; font-size: 12px; color: #666; margin-bottom: 20px; }
  .stats-box { display: flex; gap: 20px; margin-bottom: 30px; justify-content: center; }
  .stat-card { border: 1px solid #eee; padding: 15px 30px; border-radius: 8px; text-align: center; background: #f9f9f9; }
  .stat-val { font-size: 24px; font-weight: bold; margin-bottom: 5px; color: #409eff; }
  .stat-lbl { font-size: 12px; color: #666; }
  .section { margin-bottom: 40px; page-break-inside: avoid; }
  .section-title { font-size: 18px; font-weight: bold; margin-bottom: 15px; border-left: 4px solid #409eff; padding-left: 10px; background: #f0f7ff; padding-top:5px; padding-bottom:5px; }
  .summary-text { margin-bottom: 10px; font-size: 14px; color: #555; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
  th, td { border: 1px solid #ebeef5; padding: 8px; text-align: left; }
  th { background-color: #f5f7fa; color: #606266; font-weight: 600; }
  tr:nth-child(even) { background-color: #fafafa; }
`

export const buildAnalysisReportHtml = ({
  report,
  stats,
  formatFieldLabel,
}: BuildAnalysisReportHtmlOptions) => {
  const results = report.results || []
  const sections = results.map((result: Record<string, any>) => buildResultSectionHtml(result, formatFieldLabel)).join('')

  return `
    <html>
    <head>
      <style>${reportStyles}</style>
    </head>
    <body>
      <h1>智能分析报告</h1>
      <div class="meta">
        <div>分析对象: ${escapeHtml(report.subjectName || '全量数据')}</div>
        <div>生成时间: ${escapeHtml(new Date().toLocaleString())}</div>
        <div>分析ID: ${escapeHtml(report.summaryId)}</div>
      </div>

      <div class="stats-box">
        <div class="stat-card">
          <div class="stat-val" style="color: #f56c6c">${stats.danger}</div>
          <div class="stat-lbl">高风险异常</div>
        </div>
        <div class="stat-card">
          <div class="stat-val" style="color: #e6a23c">${stats.warning}</div>
          <div class="stat-lbl">中风险异常</div>
        </div>
        <div class="stat-card">
          <div class="stat-val">${stats.total}</div>
          <div class="stat-lbl">检测条目总数</div>
        </div>
      </div>

      ${sections}
    </body>
    </html>
  `
}
