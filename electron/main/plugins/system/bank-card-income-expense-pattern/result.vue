<template>
  <main class="legacy-bank-card-sections">
    <header class="summary-bar">
      <div class="summary-copy">
        <strong>{{ currentSubject?.name || '银行卡收支规律' }}</strong>
        <span>当前对象共 {{ cards.length }} 张银行卡，{{ reportRows.length }} 个收支分类</span>
      </div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <section v-for="card in cards" :key="card.number" class="card-section">
      <button class="card-header" type="button" @click="toggle(card.number)">
        <span>{{ expanded.has(card.number) ? '▾' : '▸' }}</span><div><strong>{{ card.owner }}</strong><small>{{ card.number }}</small></div>
        <dl><div><dt>总收入</dt><dd class="income">{{ money(card.income) }}</dd></div><div><dt>总支出</dt><dd class="expense">{{ money(card.expense) }}</dd></div><div><dt>收支差额</dt><dd>{{ money(card.income - card.expense) }}</dd></div></dl>
      </button>
      <div v-if="expanded.has(card.number)" class="dual-table">
        <article><header><strong>流入分类</strong><small>{{ count(card.incomeCount) }} 笔</small></header><div class="table-shell"><table><thead><tr><th>分类</th><th class="number">笔数</th><th class="number">金额</th><th class="number">占比</th></tr></thead><tbody>
          <tr v-for="row in card.incomeRows" :key="'in-' + row.index"><td>{{ row.group_name || '其他' }}</td><td class="number"><button class="link" type="button" @click="openTransactionRows(row)">{{ count(row.income_count) }}</button></td><td class="number income">{{ money(row.income_amount) }}</td><td class="number">{{ percent(row.amount_ratio) }}</td></tr>
          <tr v-if="card.incomeRows.length === 0"><td colspan="4" class="no-data">暂无收入记录</td></tr>
        </tbody></table></div></article>
        <article><header><strong>流出分类</strong><small>{{ count(card.expenseCount) }} 笔</small></header><div class="table-shell"><table><thead><tr><th>分类</th><th class="number">笔数</th><th class="number">金额</th><th class="number">占比</th></tr></thead><tbody>
          <tr v-for="row in card.expenseRows" :key="'out-' + row.index"><td>{{ row.group_name || '其他' }}</td><td class="number"><button class="link" type="button" @click="openTransactionRows(row)">{{ count(row.expense_count) }}</button></td><td class="number expense">{{ money(row.expense_amount) }}</td><td class="number">{{ percent(row.amount_ratio) }}</td></tr>
          <tr v-if="card.expenseRows.length === 0"><td colspan="4" class="no-data">暂无支出记录</td></tr>
        </tbody></table></div></article>
      </div>
    </section>
    <div v-if="!loading && reportRows.length === 0" class="empty">暂无银行卡收支规律</div>
    <div v-else-if="loading" class="empty">正在加载银行卡收支规律...</div>
    <footer v-if="nextCursor" class="empty"><button type="button" :disabled="loading" @click="loadRows">{{ loading ? '加载中…' : '加载更多' }}</button></footer>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'

const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const expanded = ref(new Set())
const datasetId = props.result.datasets?.find(item => item.name === 'results')?.datasetId || props.result.datasets?.[0]?.datasetId
const num = value => Number(value || 0)
const count = value => num(value).toLocaleString('zh-CN')
const money = value => num(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const percent = value => `${(num(value) * 100).toFixed(2)}%`

const currentSubject = computed(() => {
  const subject = Array.isArray(props.result.summary?.subjects) ? props.result.summary.subjects[0] : null
  const row = rows.value[0]
  if (!subject && !row) return null
  return { name: String(subject?.name || row?.subject_name || '未命名对象') }
})
const reportRows = computed(() => rows.value)
const cards = computed(() => {
  const map = new Map()
  reportRows.value.forEach(row => {
    const number = String(row.card_number || '未知卡号')
    if (!map.has(number)) map.set(number, { number, owner: row.subject_name || row.account_name || '未知对象', rows: [], incomeRows: [], expenseRows: [], income: 0, expense: 0, incomeCount: 0, expenseCount: 0 })
    const card = map.get(number)
    card.rows.push(row)
    if (num(row.income_count) > 0) card.incomeRows.push(row)
    if (num(row.expense_count) > 0) card.expenseRows.push(row)
    card.income += num(row.income_amount)
    card.expense += num(row.expense_amount)
    card.incomeCount += num(row.income_count)
    card.expenseCount += num(row.expense_count)
  })
  return Array.from(map.values()).sort((a, b) => b.income + b.expense - a.income - a.expense)
})
watch(() => cards.value.map(card => card.number).join('|'), () => {
  expanded.value = new Set(cards.value.map(card => card.number))
}, { immediate: true })
const toggle = number => { const next = new Set(expanded.value); next.has(number) ? next.delete(number) : next.add(number); expanded.value = next }
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openTransactionRows = async row => { const ids = rowIds(row); if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids }) }
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '银行卡收支规律分析结果' })
const loadRows = async () => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor: nextCursor.value, limit: 500 }); rows.value.push(...(page.rows || [])); nextCursor.value = page.nextCursor || null
  } finally { loading.value = false }
}
onMounted(loadRows)
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-bank-card-sections { min-height: 100vh; padding: 14px; color: #303133; background: #f7f8fa; font: 14px/1.5 Arial, sans-serif; }.summary-bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; padding: 13px 16px; border: 1px solid #dcdfe6; background: #fff; }.summary-bar strong, .summary-bar span { display: block; }.summary-bar strong { font-size: 17px; }.summary-bar span, small { color: #909399; font-size: 12px; }.summary-bar button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; color: #337ecc; background: #fff; cursor: pointer; }.summary-bar button:disabled { border-color: #dcdfe6; color: #c0c4cc; }
.card-section { margin-bottom: 12px; border: 1px solid #dcdfe6; background: #fff; }.card-header { display: grid; width: 100%; grid-template-columns: 18px minmax(180px, 1fr) auto; align-items: center; gap: 10px; padding: 12px 14px; border: 0; background: #fff; color: #303133; text-align: left; cursor: pointer; }.card-header:hover { background: #f5f7fa; }.card-header div > strong, .card-header div > small { display: block; }.card-header dl { display: flex; gap: 26px; margin: 0; }.card-header dl > div { min-width: 100px; }.card-header dt { color: #909399; font-size: 12px; }.card-header dd { margin: 2px 0 0; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }.income { color: #529b2e; }.expense { color: #c45656; }
.dual-table { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 0 12px 12px; }.dual-table article { min-width: 0; border: 1px solid #ebeef5; }.dual-table article > header { display: flex; justify-content: space-between; padding: 8px 10px; background: #fafafa; }.table-shell { overflow: auto; }table { width: 100%; min-width: 450px; border-collapse: collapse; }th, td { padding: 8px 9px; border-top: 1px solid #ebeef5; text-align: left; white-space: nowrap; }th { color: #606266; background: #f5f7fa; font-size: 12px; }.number { text-align: right; font-variant-numeric: tabular-nums; }.link { padding: 0; border: 0; background: transparent; color: #337ecc; cursor: pointer; }.no-data, .empty { color: #909399; text-align: center; }.empty { padding: 56px; background: #fff; }
@media (max-width: 900px) { .card-header { grid-template-columns: 18px 1fr; }.card-header dl { grid-column: 2; flex-wrap: wrap; }.dual-table { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .summary-bar { align-items: flex-start; gap: 10px; }.card-header dl { gap: 12px; }.card-header dl > div { min-width: 80px; } }
</style>
