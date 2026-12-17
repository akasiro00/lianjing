<template>
  <main class="legacy-grouped-table">
    <header class="result-toolbar">
      <div>
        <strong>共同交易特征</strong>
        <span>{{ totalGroups }} 个共同特征，{{ totalRows }} 条对象记录</span>
        <span v-if="truncated" class="truncated">结果超过上限，仅展示前 {{ totalRows }} 条</span>
      </div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <div class="table-shell">
      <table>
        <thead><tr><th class="sequence">序号</th><th>本方名称</th><th>分析维度（本方卡号）</th><th>共同特征（对方名称）</th><th class="number">总交易次数</th><th class="number">交易金额</th><th class="action">操作</th></tr></thead>
        <tbody>
          <template v-for="group in groups" :key="group.key">
            <tr v-for="(row, index) in group.rows" :key="group.key + '-' + row.card_number + '-' + index">
              <td v-if="index === 0" class="sequence group-cell" :rowspan="group.rows.length">{{ group.index }}</td>
              <td>{{ row.subject_name || '-' }}</td><td>{{ row.card_number || '-' }}</td>
              <td v-if="index === 0" class="group-cell feature" :rowspan="group.rows.length">{{ group.value }}</td>
              <td class="number"><button class="link" type="button" @click="openTransactionRows(row)">{{ count(row.transaction_count) }}</button></td>
              <td class="number amount">{{ money(row.total_amount) }}</td><td class="action"><button class="link" type="button" @click="openTransactionRows(row)">查看</button></td>
            </tr>
          </template>
          <tr v-if="!loading && rows.length === 0"><td colspan="7" class="empty">暂无共同交易特征</td></tr>
        </tbody>
      </table>
    </div>
    <footer v-if="rows.length > 0 || cursorHistory.length > 0 || nextCursor" class="server-pagination">
      <button type="button" :disabled="loading || cursorHistory.length === 0" @click="loadPrevious">上一页</button>
      <strong>第 {{ currentPage }} 页</strong>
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
const currentPage = computed(() => cursorHistory.value.length + 1)
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId || props.result.datasets[0]?.datasetId
const totalRows = Number(props.result?.summary?.resultRows ?? props.result?.summary?.matchedCount ?? 0)
const totalGroups = Number(props.result?.summary?.groupCount ?? 0)
const truncated = Boolean(props.result?.summary?.truncated)
const count = value => Number(value || 0).toLocaleString('zh-CN')
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const groups = computed(() => {
  const result = []
  const byKey = new Map()
  rows.value.forEach((row, rowIndex) => {
    const key = String(row.group_index || row.common_value || rowIndex)
    if (!byKey.has(key)) {
      const group = { key, index: row.group_index || result.length + 1, value: row.common_value || '-', rows: [] }
      byKey.set(key, group)
      result.push(group)
    }
    byKey.get(key).rows.push(row)
  })
  return result
})
const normalizeRowIds = input => {
  let values = input
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = values === undefined || values === null ? [] : [values]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const rowIds = row => normalizeRowIds(row?.row_ids ?? row?.row_id)
const loadTransactionRowIds = async row => {
  const embeddedIds = rowIds(row)
  if (embeddedIds.length) return embeddedIds
  if (!row?.drilldown_dataset_id || !row?.drilldown_cursor) return []
  const page = await props.resultSdk.queryDataset({
    datasetId: row.drilldown_dataset_id,
    cursor: row.drilldown_cursor,
    limit: DRILLDOWN_LIMIT
  })
  return normalizeRowIds((page?.rows || []).map(item => item.row_id))
}
const openTransactionRows = async row => {
  const ids = await loadTransactionRowIds(row)
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '共同交易特征分析结果' })
const loadPage = async cursor => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor, limit: PAGE_SIZE })
    rows.value = page.rows || []
    nextCursor.value = page.nextCursor || null
  } finally { loading.value = false }
}
const loadNext = async () => {
  if (!nextCursor.value || loading.value) return
  cursorHistory.value.push(currentCursor.value)
  currentCursor.value = nextCursor.value
  await loadPage(currentCursor.value)
}
const loadPrevious = async () => {
  if (cursorHistory.value.length === 0 || loading.value) return
  currentCursor.value = cursorHistory.value.pop() ?? null
  await loadPage(currentCursor.value)
}
onMounted(() => loadPage(null))
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-grouped-table { min-height: 100vh; color: #303133; background: #fff; font: 14px/1.5 Arial, sans-serif; }
.result-toolbar { display: flex; min-height: 54px; align-items: center; justify-content: space-between; padding: 10px 14px; border: 1px solid #dcdfe6; border-bottom: 0; background: #fafafa; }.result-toolbar div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px; }.result-toolbar strong { font-size: 16px; }.result-toolbar span { color: #909399; font-size: 12px; }.result-toolbar .truncated { color: #b88230; }
button { border: 0; background: transparent; color: #337ecc; cursor: pointer; }button:disabled { color: #c0c4cc; cursor: default; }.result-toolbar > button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; background: #fff; }
.table-shell { overflow: auto; border: 1px solid #dcdfe6; }table { width: 100%; min-width: 1050px; border-collapse: collapse; }th, td { padding: 10px 12px; border-right: 1px solid #dcdfe6; border-bottom: 1px solid #dcdfe6; text-align: left; white-space: nowrap; }th { position: sticky; top: 0; z-index: 2; color: #606266; background: #f5f7fa; }.sequence { width: 66px; text-align: center; }.group-cell { background: #fbfdff; vertical-align: middle; font-weight: 600; }.feature { min-width: 190px; color: #303133; }.number { text-align: right; font-variant-numeric: tabular-nums; }.amount { color: #c45656; }.action { position: sticky; right: 0; width: 72px; background: #fff; text-align: center; }th.action { background: #f5f7fa; }.link:hover { text-decoration: underline; }.empty { padding: 48px; color: #909399; text-align: center; }
.server-pagination { display: flex; min-height: 46px; align-items: center; justify-content: center; gap: 18px; border: 1px solid #dcdfe6; border-top: 0; background: #fff; }.server-pagination button { min-width: 70px; padding: 5px 10px; border: 1px solid #c6e2ff; border-radius: 3px; background: #fff; }.server-pagination strong { min-width: 72px; text-align: center; font-weight: 500; }
</style>
