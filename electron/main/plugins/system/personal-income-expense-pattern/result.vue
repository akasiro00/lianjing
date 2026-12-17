<template>
  <main class="legacy-income-expense-sections">
    <header class="summary-bar">
      <div class="summary-copy">
        <strong>{{ currentSubject?.name || '个人收支规律' }}</strong>
        <span>当前对象已归纳 {{ sections.length }} 类收支规律</span>
      </div>
      <div class="summary-metrics">
        <span>总收入 <b class="income">{{ money(totals.income) }}</b></span>
        <span>总支出 <b class="expense">{{ money(totals.expense) }}</b></span>
        <span>净额 <b>{{ money(totals.net) }}</b></span>
      </div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <section v-for="section in sections" :key="section.name" class="pattern-section">
      <button class="section-title" type="button" @click="toggle(section.name)">
        <strong>{{ section.name }}</strong>
        <span v-if="section.income > 0" class="income section-income">↗ 总流入 {{ money(section.income) }} 元</span>
        <span v-if="section.expense > 0" class="expense section-expense">↘ 总流出 {{ money(section.expense) }} 元</span>
        <span class="arrow">{{ expanded.has(section.name) ? '⌄' : '›' }}</span>
      </button>
      <div v-if="expanded.has(section.name)" class="dual-table">
        <article>
          <header><span class="income-dot" /><strong>收入统计</strong><small>{{ count(section.incomeCount) }} 笔</small></header>
          <div class="table-shell">
            <table>
              <thead><tr><th>序号</th><th>年份</th><th class="number">交易笔数</th><th class="number">合计收入</th><th class="number">占比</th></tr></thead>
              <tbody>
                <tr v-for="(row, index) in section.incomeRows" :key="'in-' + section.name + '-' + row.year">
                  <td>{{ index + 1 }}</td><td>{{ row.year || '未知' }}</td>
                  <td class="number"><button class="link" type="button" @click="openTransactionRows(row)">{{ count(row.income_count) }}</button></td>
                  <td class="number income">{{ money(row.income_amount) }}</td><td class="number">{{ percent(row.income_ratio) }}</td>
                </tr>
                <tr v-if="section.incomeRows.length === 0"><td colspan="5" class="no-data">暂无收入记录</td></tr>
              </tbody>
            </table>
          </div>
        </article>
        <article>
          <header><span class="expense-dot" /><strong>支出统计</strong><small>{{ count(section.expenseCount) }} 笔</small></header>
          <div class="table-shell">
            <table>
              <thead><tr><th>序号</th><th>年份</th><th class="number">交易笔数</th><th class="number">合计支出</th><th class="number">占比</th></tr></thead>
              <tbody>
                <tr v-for="(row, index) in section.expenseRows" :key="'out-' + section.name + '-' + row.year">
                  <td>{{ index + 1 }}</td><td>{{ row.year || '未知' }}</td>
                  <td class="number"><button class="link" type="button" @click="openTransactionRows(row)">{{ count(row.expense_count) }}</button></td>
                  <td class="number expense">{{ money(row.expense_amount) }}</td><td class="number">{{ percent(row.expense_ratio) }}</td>
                </tr>
                <tr v-if="section.expenseRows.length === 0"><td colspan="5" class="no-data">暂无支出记录</td></tr>
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </section>
    <div v-if="!loading && rows.length === 0" class="empty">暂无个人收支规律</div>
    <div v-else-if="loading" class="empty">正在加载个人收支规律...</div>
    <footer v-if="nextCursor" class="empty"><button type="button" :disabled="loading" @click="loadRows">{{ loading ? '加载中…' : '加载更多' }}</button></footer>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const expanded = ref(new Set(['工资类']))
const datasetId = props.result.datasets?.find(item => item.name === 'results')?.datasetId || props.result.datasets?.[0]?.datasetId
const num = value => Number(value || 0)
const count = value => num(value).toLocaleString('zh-CN')
const money = value => num(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const percent = value => `${Number((num(value) * 100).toFixed(2))}%`
const categoryOrder = ['工资类', '投资类', '贷款类', '现金类', '车房买卖类', '公司类', '个人类', '日常消费类', '其他类']

const currentSubject = computed(() => {
  const subject = Array.isArray(props.result.summary?.subjects) ? props.result.summary.subjects[0] : null
  const row = rows.value[0]
  if (!subject && !row) return null
  return { name: String(subject?.name || row?.subject_name || '未命名对象') }
})
const reportRows = computed(() => rows.value)
const totals = computed(() => reportRows.value.reduce((sum, row) => ({
  income: sum.income + num(row.income_amount),
  expense: sum.expense + num(row.expense_amount),
  net: sum.net + num(row.net_amount),
}), { income: 0, expense: 0, net: 0 }))
const sections = computed(() => {
  return categoryOrder.map(name => {
    const categoryRows = reportRows.value
      .filter(row => String(row.category || '其他类') === name)
      .sort((left, right) => String(left.year || '').localeCompare(String(right.year || '')))
    return categoryRows.reduce((section, row) => {
      section.rows.push(row)
      if (num(row.income_count) > 0) section.incomeRows.push(row)
      if (num(row.expense_count) > 0) section.expenseRows.push(row)
      section.income += num(row.income_amount)
      section.expense += num(row.expense_amount)
      section.incomeCount += num(row.income_count)
      section.expenseCount += num(row.expense_count)
      return section
    }, { name, rows: [], incomeRows: [], expenseRows: [], income: 0, expense: 0, incomeCount: 0, expenseCount: 0 })
  })
})
const toggle = name => {
  const next = new Set(expanded.value)
  next.has(name) ? next.delete(name) : next.add(name)
  expanded.value = next
}
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openTransactionRows = async row => {
  const ids = rowIds(row)
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '个人收支规律分析结果' })
const loadRows = async () => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor: nextCursor.value, limit: 500 })
    rows.value.push(...(page.rows || []))
    nextCursor.value = page.nextCursor || null
  } finally {
    loading.value = false
  }
}
onMounted(loadRows)
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-income-expense-sections { min-height: 100vh; padding: 14px; color: #303133; background: #f7f8fa; font: 14px/1.5 Arial, sans-serif; }
.summary-bar { display: grid; grid-template-columns: minmax(190px, 1fr) auto auto; align-items: center; gap: 18px; margin-bottom: 12px; padding: 14px 16px; border: 1px solid #dcdfe6; background: #fff; }
.summary-copy strong, .summary-copy span { display: block; }
.summary-copy strong { font-size: 17px; }
.summary-copy span, small { color: #909399; font-size: 12px; }
.summary-metrics { display: flex; gap: 18px; }
.summary-metrics span { color: #606266; }
.summary-metrics b { display: block; text-align: right; font-size: 16px; }
.income { color: #529b2e; }
.expense { color: #c45656; }
button { border: 0; background: transparent; cursor: pointer; }
.summary-bar > button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; color: #337ecc; background: #fff; }
.summary-bar > button:disabled { border-color: #dcdfe6; color: #c0c4cc; cursor: not-allowed; }
.pattern-section { margin-bottom: 10px; border: 1px solid #dcdfe6; border-radius: 5px; background: #fff; }
.section-title { display: grid; width: 100%; grid-template-columns: minmax(120px, 1fr) minmax(150px, auto) minmax(150px, auto) 24px; align-items: center; gap: 8px; padding: 12px 14px; color: #303133; text-align: left; }
.section-title:hover { background: #f5f7fa; }
.section-title > strong { grid-column: 1; }.section-title .arrow { grid-column: 4; text-align: right; color: #606266; font-size: 20px; }
.section-income, .section-expense { padding: 7px 10px; border-radius: 4px; background: #f0f9eb; font-variant-numeric: tabular-nums; }
.section-income { grid-column: 2; }.section-expense { grid-column: 3; background: #fef0f0; }
.dual-table { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 0 12px 12px; }
.dual-table article { min-width: 0; border: 1px solid #ebeef5; }
.dual-table article > header { display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: #fafafa; }
.dual-table article > header small { margin-left: auto; }
.income-dot, .expense-dot { width: 8px; height: 8px; border-radius: 50%; background: #67c23a; }
.expense-dot { background: #f56c6c; }
.table-shell { overflow: auto; }
table { width: 100%; min-width: 560px; border-collapse: collapse; }
th, td { padding: 8px 9px; border-top: 1px solid #ebeef5; text-align: left; white-space: nowrap; }
th { color: #606266; background: #f5f7fa; font-size: 12px; }
.number { text-align: right; font-variant-numeric: tabular-nums; }
.link { padding: 0; color: #337ecc; }
.no-data { color: #909399; text-align: center; }
.empty { padding: 56px; color: #909399; background: #fff; text-align: center; }
@media (max-width: 900px) {
  .summary-bar { grid-template-columns: 1fr; }
  .summary-metrics { justify-content: space-between; }
  .section-title { grid-template-columns: 1fr 24px; }
  .section-title .arrow { grid-column: 2; grid-row: 1; }
  .section-income, .section-expense { grid-column: 1; }
  .dual-table { grid-template-columns: 1fr; }
}
</style>
