
<template>
  <main class="semantic-result">
    <header class="result-heading">
      <div><span>分析结果</span><h2>{{ title }}</h2></div>
      <small>共命中 {{ Number(result.summary?.matchedCount || rows.length).toLocaleString('zh-CN') }} 条</small>
    </header>
    <section class="summary-band">
      <div v-for="item in summaryItems" :key="item.label"><span>{{ item.label }}</span><strong>{{ item.value }}</strong></div>
    </section>

    <section v-if="mode === 'income_expense'" class="table-shell"><table>
      <thead><tr><th class="sequence">序号</th><th>对象 / 分组</th><th>收支统计</th><th>合计 / 净额</th><th class="action">操作</th></tr></thead>
      <tbody><tr v-for="(row, index) in rows" :key="index">
        <td class="sequence">{{ index + 1 }}</td>
        <td><strong>{{ row.subject_name || row.card_number || '-' }}</strong><small>{{ row.group_name || row.category || '未分类' }}</small><small>{{ row.card_number || '-' }}</small></td>
        <td><span class="money income">收入 {{ row.income_count || 0 }} 笔 · {{ money(row.income_amount) }}</span><span class="money expense">支出 {{ row.expense_count || 0 }} 笔 · {{ money(row.expense_amount) }}</span></td>
        <td><strong>{{ money(row.total_amount) }}</strong><small>净额 {{ money(row.net_amount) }} · 占比 {{ percent(row.amount_ratio) }}</small></td>
        <td class="action"><button type="button" @click="openDetail(row)">查看</button></td>
      </tr></tbody>
    </table></section>

    <section v-else-if="mode === 'fund_report'" class="report-sections">
      <article v-for="section in reportSections" :key="section.name">
        <h3>{{ section.name }}</h3><div class="table-shell"><table>
          <thead><tr><th>指标</th><th>主体 / 账户</th><th class="right">笔数</th><th class="right">收入</th><th class="right">支出</th><th class="right">净额</th><th>说明</th><th class="action">操作</th></tr></thead>
          <tbody><tr v-for="(row, index) in section.rows" :key="index"><td>{{ row.metric || '-' }}</td><td>{{ row.subject || '-' }}</td><td class="right">{{ row.count || 0 }}</td><td class="right income">{{ money(row.income_amount) }}</td><td class="right expense">{{ money(row.expense_amount) }}</td><td class="right">{{ money(row.net_amount) }}</td><td>{{ row.note || '-' }}</td><td class="action"><button type="button" @click="openDetail(row)">查看</button></td></tr></tbody>
        </table></div>
      </article>
    </section>

    <section v-else-if="mode === 'network'" class="network-list">
      <article v-for="(row, index) in rows" :key="index" class="network-row">
        <span class="row-number">{{ pageStart + index + 1 }}</span><div class="edge"><strong>{{ row.source || '未知本方节点' }}</strong><i>→</i><strong>{{ row.target || '未知对方节点' }}</strong><div class="strength"><span :style="{ width: strength(row) + '%' }" /></div></div>
        <div class="metrics"><span>次数<strong>{{ row.count || 0 }}</strong></span><span>流入<strong class="income">{{ money(row.in_amount) }}</strong></span><span>流出<strong class="expense">{{ money(row.out_amount) }}</strong></span><span>合计<strong>{{ money(row.total_amount) }}</strong></span></div>
        <button type="button" @click="openDetail(row)">查看</button>
      </article>
    </section>

    <section v-else-if="mode === 'fund_trace'" class="trace-list">
      <article v-for="(row, index) in rows" :key="index" class="trace-row">
        <span class="row-number">{{ index + 1 }}</span><div class="route"><strong>{{ row.source || '未知来源' }}</strong><i>→</i><strong>{{ row.via_account || '未知中转账户' }}</strong><i>→</i><strong>{{ row.target || '未知去向' }}</strong><small>{{ row.in_time || '-' }} 至 {{ row.out_time || '-' }} · {{ row.time_gap || '-' }}</small></div>
        <div class="metrics"><span>流入<strong class="income">{{ money(row.in_amount) }}</strong></span><span>流出<strong class="expense">{{ money(row.out_amount) }}</strong></span><span>比例<strong>{{ row.ratio ?? '-' }}</strong></span><span>置信度<strong>{{ row.confidence ?? '-' }}</strong></span></div>
        <button type="button" @click="openDetail(row)">查看</button>
      </article>
    </section>

    <section v-else-if="mode === 'collision'" class="collision-grid">
      <article v-for="(row, index) in rows" :key="index" class="collision-item">
        <header><span>{{ index + 1 }}</span><strong>{{ row.collision_type || '碰撞条件' }}</strong><small>{{ row.collision_key || '-' }}</small></header>
        <p>{{ row.involved_people || '未识别对象' }}</p><small>{{ row.cards || '-' }}</small>
        <div class="metrics"><span>对象<strong>{{ row.people_count || 0 }}</strong></span><span>笔数<strong>{{ row.transaction_count || 0 }}</strong></span><span>金额<strong>{{ money(row.total_amount) }}</strong></span></div>
        <button type="button" @click="openDetail(row)">查看流水</button>
      </article>
    </section>

    <section v-else-if="mode === 'lending' || mode === 'dividend'" class="clue-list">
      <article v-for="(row, index) in rows" :key="index" class="clue-row">
        <span class="score">{{ row.risk_score || row.clue_score || 0 }}<small>线索分</small></span>
        <div v-if="mode === 'lending'" class="clue-main"><strong>{{ row.borrower_name || '未知借款方' }}</strong><small>{{ row.match_type || row.clue_type || '疑似放贷吃息' }}</small><p>{{ row.fund_path || '-' }}</p><div class="money-pair"><span>本金 {{ money(row.principal_amount) }}</span><span>回款 {{ money(row.repayment_amount) }}</span><span class="income">疑似利息 {{ money(row.suspected_interest) }}</span></div></div>
        <div v-else class="clue-main"><strong>{{ row.fund_carrier || row.source_names || '未知付款方' }}</strong><small>{{ row.clue_type || '疑似分红批次' }} · {{ row.batch_date_range || '-' }}</small><p>{{ row.recipient_names || '收款人待识别' }}</p><div class="money-pair"><span>{{ row.recipient_count || 0 }} 人 / {{ row.transaction_count || 0 }} 笔</span><span class="income">批次金额 {{ money(row.total_amount) }}</span><span>{{ row.risk_level || '-' }}</span></div></div>
        <button type="button" @click="openDetail(row)">查看流水</button>
      </article>
    </section>

    <section v-else-if="mode === 'timeline'" class="timeline-list">
      <article v-for="(row, index) in rows" :key="index" class="timeline-row"><span class="dot" /><time>{{ dateTime(row.transaction_time) }}</time><div><strong>{{ row.account_name || row.card_number || '未知账户' }}</strong><small>{{ row.flag || '-' }} · {{ row.opponent || '未知对手' }}</small><p>{{ row.summary || '-' }}</p></div><span class="timeline-money">{{ money(row.amount) }}</span><button type="button" @click="openDetail(row)">查看</button></article>
    </section>

    <section v-else class="relation-list">
      <article v-for="(row, index) in rows" :key="index" class="relation-row"><div class="event bank-event"><time>{{ dateTime(row.transaction_time) }}</time><strong>{{ row.account_name || row.card_number || '未知账户' }}</strong><small>{{ money(row.amount) }} / {{ row.opponent || '未知对手' }}</small></div><div class="gap"><strong>{{ row.time_diff_minutes ?? '-' }}</strong><small>分钟</small></div><div class="event call-event"><time>{{ dateTime(row.event_time) }}</time><strong>{{ row.relation_type || '通联事件' }}</strong><small>{{ row.other_name || row.other_number || row.event_summary || '-' }}</small></div><button type="button" @click="openDetail(row)">查看流水</button></article>
    </section>

    <div v-if="!loading && rows.length === 0" class="empty">暂无分析结果</div>
    <footer v-if="cursorHistory.length || nextCursor">
      <button type="button" :disabled="loading || cursorHistory.length === 0" @click="loadPrevious">上一页</button>
      <span>第 {{ cursorHistory.length + 1 }} 页</span>
      <button type="button" :disabled="loading || !nextCursor" @click="loadNext">下一页</button>
    </footer>
  </main>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const PAGE_SIZE = 50
const DRILLDOWN_LIMIT = 200
const mode = "network"
const titles = { income_expense: '收支规律', fund_report: '资金分析报告', network: '资金交易网络', fund_trace: '资金溯源', collision: '多人资金碰撞', lending: '放贷吃息线索', dividend: '股东分红线索', timeline: '交易时间轴', time_relation: '交易时间关联' }
const title = titles[mode]
const rows = ref([])
const nextCursor = ref(null)
const loading = ref(false)
const currentCursor = ref(null)
const cursorHistory = ref([])
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId
const pageStart = computed(() => cursorHistory.value.length * PAGE_SIZE)
const num = value => Number(value || 0)
const money = value => num(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const percent = value => (num(value) * 100).toFixed(2) + '%'
const dateTime = value => { const date = new Date(value); return Number.isNaN(date.getTime()) ? String(value || '-') : date.toLocaleString('zh-CN') }
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openDetail = async row => {
  let ids = rowIds(row)
  if (!ids.length && row?.drilldown_dataset_id && row?.drilldown_cursor) {
    const response = await props.resultSdk.queryDataset({ datasetId: row.drilldown_dataset_id, cursor: row.drilldown_cursor, limit: DRILLDOWN_LIMIT })
    ids = rowIds({ row_ids: (response.rows || []).map(item => item.row_id) })
  }
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const totals = computed(() => rows.value.reduce((acc, row) => {
  acc.amount += num(row.total_amount || row.amount); acc.income += num(row.income_amount || row.in_amount); acc.expense += num(row.expense_amount || row.out_amount)
  acc.net += num(row.net_amount); acc.count += num(row.transaction_count || row.count); acc.principal += num(row.principal_amount); acc.repayment += num(row.repayment_amount)
  acc.interest += num(row.suspected_interest); acc.people += num(row.people_count || row.recipient_count); acc.confidence += num(row.confidence); acc.gap += num(row.time_diff_minutes)
  return acc
}, { amount: 0, income: 0, expense: 0, net: 0, count: 0, principal: 0, repayment: 0, interest: 0, people: 0, confidence: 0, gap: 0 }))
const summaryItems = computed(() => {
  if (mode === 'income_expense') return [{ label: '分组', value: rows.value.length }, { label: '收入', value: money(totals.value.income) }, { label: '支出', value: money(totals.value.expense) }, { label: '净额', value: money(totals.value.net) }]
  if (mode === 'fund_report') return [{ label: '报告项', value: rows.value.length }, { label: '收入', value: money(totals.value.income) }, { label: '支出', value: money(totals.value.expense) }, { label: '净额', value: money(totals.value.net) }]
  if (mode === 'network') return [{ label: '关系', value: rows.value.length }, { label: '交易次数', value: totals.value.count }, { label: '流入', value: money(totals.value.income) }, { label: '流出', value: money(totals.value.expense) }]
  if (mode === 'fund_trace') return [{ label: '路径', value: rows.value.length }, { label: '流入', value: money(totals.value.income) }, { label: '流出', value: money(totals.value.expense) }, { label: '平均置信度', value: rows.value.length ? Math.round(totals.value.confidence / rows.value.length) : 0 }]
  if (mode === 'collision') return [{ label: '碰撞组', value: rows.value.length }, { label: '交易笔数', value: totals.value.count }, { label: '交易金额', value: money(totals.value.amount) }, { label: '涉及对象', value: totals.value.people }]
  if (mode === 'lending') return [{ label: '线索', value: rows.value.length }, { label: '本金', value: money(totals.value.principal) }, { label: '回款', value: money(totals.value.repayment) }, { label: '疑似利息', value: money(totals.value.interest) }]
  if (mode === 'dividend') return [{ label: '批次', value: rows.value.length }, { label: '涉及收款人', value: totals.value.people }, { label: '批次金额', value: money(totals.value.amount) }, { label: '交易笔数', value: totals.value.count }]
  if (mode === 'time_relation') return [{ label: '关联事件', value: rows.value.length }, { label: '交易金额', value: money(totals.value.amount) }, { label: '平均间隔', value: rows.value.length ? Math.round(totals.value.gap / rows.value.length) + ' 分钟' : '-' }, { label: '已加载', value: rows.value.length }]
  return [{ label: '流水', value: rows.value.length }, { label: '交易金额', value: money(totals.value.amount) }, { label: '已加载', value: rows.value.length }, { label: '结果总数', value: Number(props.result.summary?.matchedCount || rows.value.length) }]
})
const reportSections = computed(() => { const map = new Map(); rows.value.forEach(row => { const key = String(row.section || '其他'); if (!map.has(key)) map.set(key, []); map.get(key).push(row) }); return Array.from(map.entries()).map(([name, sectionRows]) => ({ name, rows: sectionRows })) })
const maxNetworkAmount = computed(() => Math.max(1, ...rows.value.map(row => num(row.total_amount))))
const strength = row => Math.max(4, Math.round(num(row.total_amount) / maxNetworkAmount.value * 100))
const loadPage = async cursor => {
  if (!datasetId || loading.value) return
  loading.value = true
  try { const page = await props.resultSdk.queryDataset({ datasetId, cursor, limit: PAGE_SIZE }); rows.value = page.rows || []; nextCursor.value = page.nextCursor || null }
  finally { loading.value = false }
}
const loadNext = async () => {
  if (!nextCursor.value || loading.value) return
  cursorHistory.value.push(currentCursor.value)
  currentCursor.value = nextCursor.value
  await loadPage(currentCursor.value)
}
const loadPrevious = async () => {
  if (!cursorHistory.value.length || loading.value) return
  currentCursor.value = cursorHistory.value.pop() || null
  await loadPage(currentCursor.value)
}
onMounted(() => loadPage(null))
</script>
<style scoped>
* { box-sizing: border-box; }.semantic-result { min-height: 100vh; padding: 16px; color: #303133; background: #fff; font: 14px/1.5 Arial, sans-serif; }
.result-heading { display: flex; align-items: end; justify-content: space-between; gap: 16px; margin-bottom: 12px; }.result-heading span, .result-heading small { color: #909399; }.result-heading h2 { margin: 2px 0 0; font-size: 20px; letter-spacing: 0; }
.summary-band { display: grid; grid-template-columns: repeat(4, minmax(130px, 1fr)); margin-bottom: 16px; border-block: 1px solid #e4e7ed; background: #fafafa; }.summary-band div { padding: 12px 16px; border-right: 1px solid #e4e7ed; }.summary-band div:last-child { border: 0; }.summary-band span { display: block; color: #909399; }.summary-band strong { font-size: 18px; }
.table-shell { overflow: auto; border: 1px solid #e4e7ed; border-radius: 6px; }table { width: 100%; border-collapse: collapse; }th, td { padding: 10px 12px; border-bottom: 1px solid #ebeef5; text-align: left; white-space: nowrap; }th { background: #f5f7fa; color: #606266; }td small, td span { display: block; }.sequence { width: 68px; text-align: center; }.right { text-align: right; }.action { position: sticky; right: 0; width: 76px; background: #fff; text-align: center; }th.action { background: #f5f7fa; }
button { padding: 0; border: 0; background: transparent; color: #409eff; cursor: pointer; }.money { padding: 2px 0; }.income { color: #67c23a; }.expense { color: #f56c6c; }
.report-sections { display: grid; gap: 16px; }.report-sections article h3 { margin: 0; padding: 8px 12px; border-left: 3px solid #409eff; font-size: 15px; }
.network-list, .trace-list, .clue-list, .timeline-list, .relation-list { display: grid; gap: 8px; }.network-row, .trace-row, .clue-row, .relation-row { display: grid; grid-template-columns: 44px minmax(280px, 1fr) auto 72px; align-items: center; gap: 14px; padding: 12px; border-bottom: 1px solid #ebeef5; }.row-number { color: #909399; text-align: center; }.edge, .route { min-width: 0; }.edge > strong, .route > strong { display: inline; }.edge i, .route i { padding: 0 8px; color: #909399; font-style: normal; }.route small { display: block; margin-top: 5px; color: #909399; }.strength { height: 4px; margin-top: 8px; background: #ebeef5; }.strength span { display: block; height: 100%; background: #409eff; }.metrics { display: flex; gap: 16px; }.metrics span { color: #909399; }.metrics strong { display: block; color: #303133; }
.collision-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 10px; }.collision-item { padding: 14px; border: 1px solid #e4e7ed; border-radius: 8px; }.collision-item header { display: flex; gap: 8px; align-items: baseline; }.collision-item header span, .collision-item small { color: #909399; }.collision-item p { margin: 10px 0 2px; }.collision-item .metrics { margin: 12px 0; }
.clue-row { grid-template-columns: 72px minmax(320px, 1fr) 90px; border: 1px solid #e4e7ed; border-radius: 8px; }.score { color: #f56c6c; font-size: 24px; text-align: center; }.score small { display: block; color: #909399; font-size: 12px; }.clue-main > strong { font-size: 16px; }.clue-main > small { margin-left: 10px; color: #909399; }.clue-main p { margin: 8px 0; color: #606266; }.money-pair { display: flex; flex-wrap: wrap; gap: 14px; }
.timeline-row { position: relative; display: grid; grid-template-columns: 18px 170px minmax(260px, 1fr) 150px 60px; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #ebeef5; }.timeline-row .dot { width: 10px; height: 10px; border: 2px solid #409eff; border-radius: 50%; background: #fff; }.timeline-row time, .timeline-row small { color: #909399; }.timeline-row p { margin: 3px 0 0; }.timeline-money { text-align: right; font-weight: 600; }
.relation-row { grid-template-columns: minmax(220px, 1fr) 72px minmax(220px, 1fr) 80px; border: 1px solid #e4e7ed; border-radius: 8px; }.event { padding: 10px 12px; border-left: 3px solid #409eff; }.call-event { border-color: #67c23a; }.event time, .event small { display: block; color: #909399; }.gap { text-align: center; }.gap strong, .gap small { display: block; }
.empty { padding: 48px; color: #909399; text-align: center; }footer { padding: 14px; text-align: center; }footer button { min-height: 32px; padding: 0 14px; border: 1px solid #c0c4cc; background: #fff; }
.network-row, .trace-row, .collision-item, .clue-row, .timeline-row, .relation-row { contain: layout paint style; content-visibility: auto; contain-intrinsic-size: 0 92px; }
@media (max-width: 760px) { .semantic-result { padding: 8px; }.summary-band { grid-template-columns: repeat(2, 1fr); }.network-row, .trace-row { grid-template-columns: 36px minmax(260px, 1fr) auto; overflow-x: auto; }.network-row .metrics, .trace-row .metrics { grid-column: 2 / -1; }.timeline-row { grid-template-columns: 18px minmax(120px, 1fr) 80px; }.timeline-row time { grid-column: 2; }.timeline-row div { grid-column: 2; }.relation-row { grid-template-columns: 1fr; }.gap { display: flex; gap: 4px; justify-content: center; }.result-heading { align-items: start; flex-direction: column; } }
</style>
