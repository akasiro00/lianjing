<template>
  <main class="legacy-short-time-table">
    <header class="result-toolbar">
      <div><strong>短时间收支关联明细</strong><span>{{ totalRows }} 组匹配</span></div>
      <div class="toolbar-actions">
        <button type="button" :disabled="selectedRows.length === 0" @click="openSelected">查看所选流水</button>
        <button type="button" :disabled="rows.length === 0" @click="openCurrentPage">查看本页流水</button>
        <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
      </div>
    </header>

    <div class="table-shell">
      <table>
        <thead><tr><th class="check"><input type="checkbox" :checked="allSelected" @change="toggleAll"></th><th class="sequence">序号</th><th>本方卡号/账号</th><th>收入时间</th><th>收入对手</th><th class="number">收入金额</th><th>支出时间</th><th>支出去向</th><th class="number">支出金额</th><th class="number">时间差</th><th class="number">金额差</th><th class="number">覆盖率</th><th class="action">操作</th></tr></thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="row.index || index" class="pair-group" :class="{ selected: selected.has(index) }">
            <td class="check"><input type="checkbox" :checked="selected.has(index)" @change="toggleRow(index)"></td><td class="sequence">{{ row.index || index + 1 }}</td>
            <td><strong>{{ row.card_number || '-' }}</strong></td><td>{{ row.income_time || '-' }}</td><td>{{ row.income_opponent || '-' }}</td><td class="number income">{{ money(row.income_amount) }}</td>
            <td>{{ row.expense_time || '-' }}</td><td>{{ row.expense_opponent || '-' }}</td><td class="number expense">{{ money(row.expense_amount) }}</td>
            <td class="number">{{ timeGap(row) }}</td><td class="number">{{ money(amountGap(row)) }}</td><td class="number">{{ ratio(row) }}</td>
            <td class="action"><button class="link" type="button" @click="openTransactionRows(row)">查看</button></td>
          </tr>
          <tr v-if="loading"><td colspan="13" class="empty">正在加载...</td></tr>
          <tr v-if="!loading && rows.length === 0"><td colspan="13" class="empty">暂无短时间收支关联流水</td></tr>
        </tbody>
      </table>
    </div>
    <footer v-if="rows.length > 0 || totalRows > 0" class="server-pagination">
      <span>共 {{ totalRows }} 条</span>
      <div>
        <button type="button" :disabled="loading || currentPage <= 1" @click="previousPage">上一页</button>
        <strong>第 {{ currentPage }} / {{ totalPages }} 页</strong>
        <button type="button" :disabled="loading || !nextCursor" @click="nextPage">下一页</button>
      </div>
      <span>每页 {{ PAGE_SIZE }} 条</span>
    </footer>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const PAGE_SIZE = 50
const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const currentPage = ref(1)
const pageCursors = ref([null])
const selected = ref(new Set())
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId || props.result.datasets[0]?.datasetId
const totalRows = computed(() => {
  const matchedCount = Number(props.result?.summary?.matchedCount)
  if (Number.isFinite(matchedCount) && matchedCount >= 0) return matchedCount
  return (currentPage.value - 1) * PAGE_SIZE + rows.value.length + (nextCursor.value ? 1 : 0)
})
const totalPages = computed(() => Math.max(1, Math.ceil(totalRows.value / PAGE_SIZE)))
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const amountGap = row => Math.abs(Number(row.income_amount || 0) - Number(row.expense_amount || 0))
const ratio = row => Number(row.ratio || row.match_ratio || (Number(row.income_amount || 0) ? Number(row.expense_amount || 0) / Number(row.income_amount) : 0)).toFixed(2)
const timeGap = row => row.time_diff_text || (row.time_diff_minutes === undefined ? '-' : `${row.time_diff_minutes} 分钟`)
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const selectedRows = computed(() => rows.value.filter((row, index) => selected.value.has(index)))
const allSelected = computed(() => rows.value.length > 0 && selected.value.size === rows.value.length)
const toggleRow = index => { const next = new Set(selected.value); next.has(index) ? next.delete(index) : next.add(index); selected.value = next }
const toggleAll = () => { selected.value = allSelected.value ? new Set() : new Set(rows.value.map((_, index) => index)) }
const openIds = async targetRows => {
  const ids = Array.from(new Set(targetRows.flatMap(rowIds))).slice(0, 200)
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const openTransactionRows = row => openIds([row])
const openSelected = () => openIds(selectedRows.value)
const openCurrentPage = () => openIds(rows.value)
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '短时间收支分析结果' })
const loadPage = async (pageNumber, cursor) => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor, limit: PAGE_SIZE })
    rows.value = page.rows || []
    currentPage.value = pageNumber
    nextCursor.value = page.nextCursor || null
    pageCursors.value[pageNumber] = nextCursor.value
    selected.value = new Set()
  } finally { loading.value = false }
}
const previousPage = () => currentPage.value > 1
  && loadPage(currentPage.value - 1, pageCursors.value[currentPage.value - 2] || null)
const nextPage = () => nextCursor.value
  && loadPage(currentPage.value + 1, nextCursor.value)
onMounted(() => loadPage(1, null))
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-short-time-table { min-height: 100vh; color: #303133; background: #fff; font: 13px/1.45 Arial, sans-serif; }
.result-toolbar { display: flex; min-height: 54px; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 12px; border: 1px solid #dcdfe6; border-bottom: 0; background: #fafafa; }.result-toolbar > div:first-child { display: flex; align-items: baseline; gap: 10px; }.result-toolbar strong { font-size: 15px; }.result-toolbar span { color: #909399; }.toolbar-actions { display: flex; gap: 8px; }
button { padding: 5px 10px; border: 1px solid #c6e2ff; border-radius: 3px; background: #fff; color: #337ecc; cursor: pointer; }button:disabled { border-color: #ebeef5; color: #c0c4cc; cursor: default; }.link { padding: 0; border: 0; background: transparent; }.table-shell { overflow: auto; border: 1px solid #dcdfe6; }table { width: 100%; min-width: 1600px; border-collapse: collapse; }th, td { padding: 8px 9px; border-right: 1px solid #ebeef5; border-bottom: 1px solid #ebeef5; text-align: left; white-space: nowrap; }th { position: sticky; top: 0; z-index: 3; color: #606266; background: #f5f7fa; }.pair-group { background: #f2f8ff; }.pair-group:nth-child(even) { background: #eaf4ff; }.pair-group.selected { box-shadow: inset 3px 0 #409eff; background: #d9ecff; }.check, .sequence { width: 48px; text-align: center; }.number { text-align: right; font-variant-numeric: tabular-nums; }.income { color: #529b2e; font-weight: 600; }.expense { color: #c45656; font-weight: 600; }.action { position: sticky; right: 0; width: 68px; background: inherit; text-align: center; }.empty { padding: 48px; color: #909399; text-align: center; }
.server-pagination { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; min-height: 46px; padding: 7px 12px; border: 1px solid #dcdfe6; border-top: 0; color: #606266; }.server-pagination > div { display: flex; align-items: center; gap: 10px; }.server-pagination > span:last-child { text-align: right; }.server-pagination strong { min-width: 88px; text-align: center; font-weight: 500; }
</style>
