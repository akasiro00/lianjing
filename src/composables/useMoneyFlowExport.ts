/**
 * @file useMoneyFlowExport.ts
 * @description 资金穿透分析 — PDF 报告导出 composable
 *
 * 从 MoneyFlow.vue 提取的 173 行 exportReport 逻辑
 */

import { ref, type Ref } from 'vue'
import { exportPdfDocument } from '@/composables/report/pdfExport'
import { generateMoneyFlowReport } from '@/utils/graphAnalysis'
import type { MoneyFlowChartData, MoneyFlowDirection } from '@/types/moneyFlow'

export function useMoneyFlowExport(
    chartData: Ref<MoneyFlowChartData | null>,
    targetAccount: Ref<string>,
    direction: Ref<MoneyFlowDirection>,
    depth: Ref<number>,
    filterAmountOp: Ref<string>,
    filterAmountVal: Ref<number | undefined>,
    getDisplayName: (id: string) => string,
    sankeyRef: Ref<any>,
) {
    const exporting = ref(false)

    const exportReport = async () => {
        if (!chartData.value) return
        exporting.value = true

        try {
            // 1. 获取图表图片
            const imgData = sankeyRef.value?.getChartImage()

            // 2. 基础数据
            const nodesCount = chartData.value.nodes.length
            const linksCount = chartData.value.links.length
            const dirLabel = direction.value === 'out' ? '资金流出' : (direction.value === 'in' ? '资金流入' : '双向往来')

            // 3. 生成文本报告
            const textReport = generateMoneyFlowReport(targetAccount.value, chartData.value, direction.value)

            // Markdown → HTML 简单转换
            const structuredText = textReport.split('\n').map(line => {
                line = line.trim()
                if (line.startsWith('## ')) return `<h3>${line.replace('## ', '')}</h3>`
                if (line.startsWith('### ')) return `<h4>${line.replace('### ', '')}</h4>`
                if (line.startsWith('**') && line.endsWith('**')) return `<strong>${line.replace(/\*\*/g, '')}</strong>`
                line = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                if (line.match(/^\d+\./)) return `<div style="margin-left:20px; text-indent:-20px;">${line}</div>`
                if (line === '') return '<br/>'
                return `<p>${line}</p>`
            }).join('')

            // 4. 排行列表
            const listByAmount = [...chartData.value.links]
                .filter(l => !l.source.startsWith('Others_') && !l.target.startsWith('Others_'))
                .sort((a, b) => b.value - a.value).slice(0, 20)

            const listByCount = [...chartData.value.links]
                .filter(l => !l.source.startsWith('Others_') && !l.target.startsWith('Others_'))
                .sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 20)

            // 5. 构建 HTML
            const html = buildReportHtml({
                targetAccount: targetAccount.value,
                dirLabel,
                depth: depth.value,
                nodesCount,
                linksCount,
                filterAmountOp: filterAmountOp.value,
                filterAmountVal: filterAmountVal.value,
                structuredText,
                imgData,
                listByAmount,
                listByCount,
                getDisplayName,
            })

            // 6. 导出 PDF
            const fileName = `${targetAccount.value}_资金穿透报告.pdf`
            await exportPdfDocument({ html, fileName })
        } finally {
            exporting.value = false
        }
    }

    return { exporting, exportReport }
}

// ── HTML 模板构建（内部函数）──────────────

function buildReportHtml(opts: {
    targetAccount: string
    dirLabel: string
    depth: number
    nodesCount: number
    linksCount: number
    filterAmountOp: string
    filterAmountVal: number | undefined
    structuredText: string
    imgData: string | null
    listByAmount: any[]
    listByCount: any[]
    getDisplayName: (id: string) => string
}): string {
    const renderRows = (list: any[], highlightCol: 'amount' | 'count') =>
        list.map((l, i) => `
            <tr>
                <td style="text-align:center">${i + 1}</td>
                <td>${opts.getDisplayName(l.source)}<br/><span style="color:#999;font-size:10px">${l.source}</span></td>
                <td>${opts.getDisplayName(l.target)}<br/><span style="color:#999;font-size:10px">${l.target}</span></td>
                <td style="text-align:right;${highlightCol === 'count' ? ' font-weight:bold; color:#409eff;' : ''}">${l.count || 0}</td>
                <td style="text-align:right;${highlightCol === 'amount' ? '' : ' color:#666;'}" class="${highlightCol === 'amount' ? 'amount' : ''}">${l.value.toLocaleString()}</td>
            </tr>
        `).join('')

    const tableHeader = `
        <thead><tr>
            <th width="50">排名</th><th>发起方</th><th>接收方</th>
            <th width="120" style="text-align:right">交易笔数</th>
            <th width="150" style="text-align:right">累计金额 (元)</th>
        </tr></thead>`

    return `<html>
    <head><style>
        body { font-family: 'SimSun', 'Songti SC', sans-serif; padding: 40px; color: #333; line-height: 1.6; }
        h1 { text-align: center; border-bottom: 2px solid #ddd; padding-bottom: 20px; margin-bottom: 30px; }
        .meta { text-align: right; font-size: 12px; color: #666; margin-bottom: 20px; }
        .report-body { font-size: 14px; text-align: justify; margin-bottom: 30px; }
        .summary-box { background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 30px; border-left: 5px solid #409eff; }
        .summary-item { margin-bottom: 10px; font-size: 14px; }
        .chart-box { margin-bottom: 30px; text-align: center; border: 1px solid #eee; padding: 10px; page-break-inside: avoid; }
        .chart-img { max-width: 100%; height: auto; }
        .section-title { font-size: 18px; font-weight: bold; margin-bottom: 15px; margin-top: 30px; border-bottom: 1px dashed #ccc; padding-bottom: 5px; }
        h3 { color: #409eff; margin-top: 20px; margin-bottom: 10px; font-size: 16px; border-left: 3px solid #409eff; padding-left: 8px; background: #f2f6fc; padding-top: 5px; padding-bottom: 5px; }
        p { margin-bottom: 10px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
        th, td { border: 1px solid #ebeef5; padding: 8px; text-align: left; }
        th { background-color: #f5f7fa; color: #606266; font-weight: 600; }
        .amount { color: #67c23a; font-weight: bold; text-align: right; }
    </style></head>
    <body>
        <h1>资金穿透分析报告</h1>
        <div class="meta">
            <div>分析对象: ${opts.targetAccount}</div>
            <div>分析方向: ${opts.dirLabel} (深度: ${opts.depth})</div>
            <div>生成时间: ${new Date().toLocaleString()}</div>
        </div>
        <div class="report-body">${opts.structuredText}</div>
        <div class="summary-box">
            <div class="summary-item"><strong>数据摘要：</strong></div>
            <div class="summary-item">本次分析涉及节点 <strong>${opts.nodesCount}</strong> 个，资金路径 <strong>${opts.linksCount}</strong> 条。</div>
            ${opts.filterAmountVal ? `<div class="summary-item">筛选条件：金额 ${opts.filterAmountOp} ${opts.filterAmountVal}</div>` : ''}
        </div>
        <div class="chart-box">
            <div style="margin-bottom:10px; color:#999; font-size:12px;">资金流向桑基图</div>
            ${opts.imgData ? `<img src="${opts.imgData}" class="chart-img" />` : '<div>(无法获取图表图片)</div>'}
        </div>
        <div class="section-title">TOP 20 主要资金流向 (按金额)</div>
        <table>${tableHeader}<tbody>${renderRows(opts.listByAmount, 'amount')}</tbody></table>
        <div class="section-title">TOP 20 高频交易往来 (按笔数)</div>
        <table>${tableHeader}<tbody>${renderRows(opts.listByCount, 'count')}</tbody></table>
        <div style="margin-top: 20px; font-size: 12px; color: #999; text-align: center;">报告系统生成，仅供参考。</div>
    </body></html>`
}
