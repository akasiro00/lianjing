<template>
  <main class="legacy-pending-table">
    <header class="result-toolbar">
      <div><strong>待调单聚合结果</strong><span>共 {{ totalRows.toLocaleString('zh-CN') }} 个交易对手</span></div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <div class="table-shell">
      <table>
        <thead><tr><th class="sequence">序号</th><th>对方卡号/账号</th><th>对方姓名</th><th class="number">总交易次数</th><th class="number">总交易金额</th><th class="action">操作</th></tr></thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="row.opponent_account + '-' + index">
            <td class="sequence">{{ pageStart + index + 1 }}</td><td>{{ row.opponent_account || '-' }}</td><td>{{ row.opponent_name || '-' }}</td>
            <td class="number"><button class="link" type="button" @click="openTransactionRows(row)">{{ count(row.transaction_count) }}</button></td>
            <td class="number amount">{{ money(row.total_amount) }}</td><td class="action"><button class="link" type="button" @click="openTransactionRows(row)">查看</button></td>
          </tr>
          <tr v-if="!loading && rows.length === 0"><td colspan="6" class="empty">暂无待调单分析结果</td></tr>
        </tbody>
      </table>
    </div>

    <footer class="client-pagination">
      <span>共 {{ totalRows }} 条 · 第 {{ page }} 页</span>
      <button type="button" :disabled="loading || cursorHistory.length === 0" @click="loadPrevious">上一页</button>
      <button type="button" :disabled="loading || !nextCursor" @click="loadNext">下一页</button>
    </footer>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const PAGE_SIZE = 50
const DRILLDOWN_LIMIT = 200
const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const currentCursor = ref(null)
const cursorHistory = ref([])
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId || props.result.datasets[0]?.datasetId
const totalRows = computed(() => Number(props.result.summary?.materializedCount ?? props.result.summary?.matchedCount ?? rows.value.length))
const page = computed(() => cursorHistory.value.length + 1)
const pageStart = computed(() => cursorHistory.value.length * PAGE_SIZE)
const count = value => Number(value || 0).toLocaleString('zh-CN')
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const loadTransactionRowIds = async row => {
  const embeddedIds = rowIds(row)
  if (embeddedIds.length) return embeddedIds
  if (!row?.drilldown_dataset_id || !row?.drilldown_cursor) return []
  const response = await props.resultSdk.queryDataset({ datasetId: row.drilldown_dataset_id, cursor: row.drilldown_cursor, limit: DRILLDOWN_LIMIT })
  return rowIds({ row_ids: (response.rows || []).map(item => item.row_id) })
}
const openTransactionRows = async row => { const ids = await loadTransactionRowIds(row); if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids }) }
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '待调单分析结果' })
const loadPage = async cursor => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const response = await props.resultSdk.queryDataset({ datasetId, cursor, limit: PAGE_SIZE })
    rows.value = response.rows || []
    nextCursor.value = response.nextCursor || null
  } finally { loading.value = false }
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
* { box-sizing: border-box; }
.legacy-pending-table { min-height: 100vh; color: #303133; background: #fff; font: 14px/1.5 Arial, sans-serif; }
.result-toolbar { display: flex; min-height: 54px; align-items: center; justify-content: space-between; padding: 10px 14px; border: 1px solid #dcdfe6; border-bottom: 0; background: #fafafa; }.result-toolbar div { display: flex; align-items: baseline; gap: 10px; }.result-toolbar strong { font-size: 16px; }.result-toolbar span { color: #909399; font-size: 12px; }
button { border: 0; background: transparent; color: #337ecc; cursor: pointer; }button:disabled { color: #c0c4cc; cursor: default; }.result-toolbar > button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; background: #fff; }
.table-shell { overflow: auto; border: 1px solid #dcdfe6; }table { width: 100%; min-width: 840px; border-collapse: collapse; }th, td { padding: 10px 12px; border-right: 1px solid #ebeef5; border-bottom: 1px solid #ebeef5; text-align: left; white-space: nowrap; }th { background: #f5f7fa; color: #606266; }.sequence { width: 68px; text-align: center; }.number { text-align: right; font-variant-numeric: tabular-nums; }.amount { color: #c45656; }.action { width: 74px; text-align: center; }.link:hover { text-decoration: underline; }.empty { padding: 48px; color: #909399; text-align: center; }
.client-pagination { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 12px 14px; border: 1px solid #dcdfe6; border-top: 0; color: #606266; }.client-pagination button { min-width: 68px; padding: 5px 10px; border: 1px solid #dcdfe6; border-radius: 3px; background: #fff; }.client-pagination select { margin: 0 4px; padding: 4px; border: 1px solid #dcdfe6; }
</style>
