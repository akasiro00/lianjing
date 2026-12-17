import { BaseAnalyzer, type AnalysisSubject } from '../../BaseAnalyzer'
import { escapeHtml } from '@/components/common/virtualDataTableUtils'
import { logger } from '@/utils/logger'

/**
 * 快进快出分析器 - 检测资金在短时间内流入后迅速流出的异常行为
 */
export class FastPassAnalyzer extends BaseAnalyzer {
    constructor(caseId: number | string, targetSubject: AnalysisSubject | null = null) {
        super(caseId, targetSubject)
        this.name = '快进快出'
        this.description = '检测资金短时间内流入后迅速流出的异常模式'
    }

    /**
     * 执行快进快出分析
     * @param {Object} params { timeWindowHours: 数小时内, minAmount: 最小金额 }
     */
    async analyze(params: any = {}) {
        // Merge runtime params with config
        const config = { ...this.config, ...params };

        const timeWindowHours = config.timeWindowHours || 2;
        const minAmount = config.minAmount || 50000;
        const amountMatchRatio = config.amountMatchRatio || 0.8;

        logger.info(`[FastPass] Analyzing with window=${timeWindowHours}h, min=${minAmount}, ratio=${amountMatchRatio}`);

        try {
            const accounts = this.targetSubject?.accounts?.bank?.map(String).filter(Boolean) || []
            const maxRows = Number(config.maxRows || 50000)
            const [inTransactions, outTransactions] = await Promise.all([
                this.fetchBankTransactions('借', accounts, maxRows),
                this.fetchBankTransactions('贷', accounts, maxRows)
            ])

            const data = this.detectFastPass(
                inTransactions,
                outTransactions,
                timeWindowHours,
                minAmount,
                amountMatchRatio
            )

            const summary = data.length > 0
                ? `检测到 ${data.length} 笔快进快出交易，最快 ${data[0].hours_diff.toFixed(1)} 小时完成进出`
                : `未检测到 ${timeWindowHours} 小时内的快进快出交易`

            const level = data.length > 10 ? 'danger' : (data.length > 0 ? 'warning' : 'info')

            return this.createResult('fast_pass', this.name, data, summary, level)
        } catch (error: any) {
            logger.error('[FastPass] Analyze failed:', error)
            return this.createResult('fast_pass', this.name, [], '查询失败: ' + (error?.message || String(error)), 'danger')
        }
    }

    private async fetchBankTransactions(flag: string, accounts: string[], maxRows: number): Promise<any[]> {
        if (!window.electronAPI) {
            throw new Error('Electron API not available')
        }

        const rows: any[] = []
        const pageSize = 5000
        const cappedMaxRows = Math.min(Math.max(Number(maxRows) || 50000, pageSize), 200000)
        const filters: Record<string, string | string[]> = { debit_credit_flag: [flag] }
        if (accounts.length > 0) {
            filters.card_number = accounts
        }

        for (let page = 1; rows.length < cappedMaxRows; page++) {
            const res = await window.electronAPI.data.get({
                caseId: this.caseId,
                dataType: 'bank',
                page,
                pageSize,
                filters,
                orderBy: 'transaction_time',
                orderDir: 'asc'
            })

            if (!res.success) {
                throw new Error(res.message || 'Failed to fetch bank transactions')
            }

            const pageRows = Array.isArray(res.data) ? res.data : []
            rows.push(...pageRows)

            const total = Number((res as any).total)
            if (pageRows.length < pageSize || (Number.isFinite(total) && rows.length >= total)) {
                break
            }
        }

        return rows.slice(0, cappedMaxRows)
    }

    private detectFastPass(
        inTransactions: any[],
        outTransactions: any[],
        timeWindowHours: number,
        minAmount: number,
        amountMatchRatio: number
    ): any[] {
        const outByCard = new Map<string, Array<any & { _ts: number; _amount: number }>>()

        outTransactions.forEach(row => {
            const card = String(row.card_number || '')
            const timestamp = this.toTimestamp(row.transaction_time)
            const amount = Math.abs(Number(row.transaction_amount || 0))
            if (!card || !Number.isFinite(timestamp) || !Number.isFinite(amount)) return
            const list = outByCard.get(card) || []
            list.push({ ...row, _ts: timestamp, _amount: amount })
            outByCard.set(card, list)
        })

        outByCard.forEach(list => list.sort((a, b) => a._ts - b._ts))

        const matches: any[] = []
        inTransactions.forEach(row => {
            const card = String(row.card_number || '')
            const inTs = this.toTimestamp(row.transaction_time)
            const inAmount = Math.abs(Number(row.transaction_amount || 0))
            if (!card || !Number.isFinite(inTs) || !Number.isFinite(inAmount) || inAmount < minAmount) return

            const outRows = outByCard.get(card) || []
            for (const outRow of outRows) {
                const hoursDiff = (outRow._ts - inTs) / (1000 * 60 * 60)
                if (hoursDiff <= 0) continue
                if (hoursDiff > timeWindowHours) break
                if (outRow._amount >= inAmount * amountMatchRatio) {
                    matches.push({
                        card_number: card,
                        customer_name: row.customer_name,
                        in_time: row.transaction_time,
                        in_amount: inAmount,
                        in_from: row.counterparty_name,
                        out_time: outRow.transaction_time,
                        out_amount: outRow._amount,
                        out_to: outRow.counterparty_name,
                        hours_diff: hoursDiff
                    })
                }
            }
        })

        return matches
            .sort((a, b) => a.hours_diff - b.hours_diff || b.in_amount - a.in_amount)
            .slice(0, 100)
    }

    private toTimestamp(value: any): number {
        if (!value) return Number.NaN
        const timestamp = new Date(value).getTime()
        return Number.isFinite(timestamp) ? timestamp : Number.NaN
    }

    renderResult(data: any[]) {
        if (!data || data.length === 0) {
            return '<div class="empty-result" style="padding:40px; text-align:center; color:#999;">✓ 未发现快进快出异常</div>'
        }

        let html = `
      <div class="result-summary" style="padding:15px; background:#fef0f0; border-left:4px solid #f56c6c; margin-bottom:15px;">
        <strong>⚡ 发现 ${data.length} 笔快进快出交易</strong>
        <p style="margin:5px 0 0; font-size:0.9rem;">资金短时间内流入后迅速流出，可能存在洗钱或过账行为</p>
      </div>
      
      <table class="analysis-result-table" style="width:100%; border-collapse:collapse; font-size:0.9rem;">
        <thead style="background:#f5f7fa;">
          <tr>
            <th style="padding:10px; border:1px solid #e0e0e0;">账号/户名</th>
            <th style="padding:10px; border:1px solid #e0e0e0;">流入时间</th>
            <th style="padding:10px; border:1px solid #e0e0e0; text-align:right;">流入金额</th>
            <th style="padding:10px; border:1px solid #e0e0e0;">流出时间</th>
            <th style="padding:10px; border:1px solid #e0e0e0; text-align:right;">流出金额</th>
            <th style="padding:10px; border:1px solid #e0e0e0; text-align:center; background:#fff3cd;">时间差(小时)</th>
          </tr>
        </thead>
        <tbody>
    `

        data.forEach((row, index) => {
            const rowStyle = index % 2 === 0 ? 'background:#fafafa;' : ''
            html += `<tr style="${rowStyle}">`
            html += `<td style="padding:8px; border:1px solid #e0e0e0;">${escapeHtml(row.customer_name)}<br><small style="color:#909399; font-family:monospace;">${escapeHtml(row.card_number)}</small></td>`
            html += `<td style="padding:8px; border:1px solid #e0e0e0;">${escapeHtml(this.formatDate(row.in_time))}</td>`
            html += `<td style="padding:8px; border:1px solid #e0e0e0; text-align:right; color:#67c23a; font-weight:bold;">¥${this.formatAmount(row.in_amount)}</td>`
            html += `<td style="padding:8px; border:1px solid #e0e0e0;">${escapeHtml(this.formatDate(row.out_time))}</td>`
            html += `<td style="padding:8px; border:1px solid #e0e0e0; text-align:right; color:#f56c6c; font-weight:bold;">¥${this.formatAmount(row.out_amount)}</td>`
            html += `<td style="padding:8px; border:1px solid #e0e0e0; text-align:center; font-weight:bold; color:#e6a23c;">${escapeHtml(Number(row.hours_diff).toFixed(1))}</td>`
            html += '</tr>'
        })

        html += '</tbody></table>'
        return html
    }
}
