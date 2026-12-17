<template>
  <main class="legacy-matrix">
    <header class="result-toolbar">
      <div><strong>相互交易矩阵</strong><span>{{ subjects.length }} 个对象，{{ rows.length }} 组双向关系</span></div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <div class="matrix-shell">
      <table v-if="subjects.length" class="matrix">
        <thead><tr><th class="matrix-corner"><span>对方</span><small>已选择本方</small></th><th v-for="target in subjects" :key="'head-' + target.key" :title="target.label">{{ target.label }}</th></tr></thead>
        <tbody>
          <tr v-for="source in subjects" :key="'row-' + source.key">
            <th class="row-head" :title="source.label">{{ source.label }}</th>
            <td v-for="target in subjects" :key="source.key + '-' + target.key" class="matrix-cell" :class="{ diagonal: source.key === target.key }">
              <template v-if="source.key !== target.key && cell(source.key, target.key)">
                <button class="count-link" type="button" @click="openTransactionRows(cell(source.key, target.key))">交易次数：{{ count(cell(source.key, target.key).transaction_count) }}</button>
                <span>转入金额：<strong class="income">{{ money(amounts(source.key, cell(source.key, target.key)).incoming) }}</strong></span>
                <span>转出金额：<strong class="expense">{{ money(amounts(source.key, cell(source.key, target.key)).outgoing) }}</strong></span>
              </template>
              <span v-else-if="source.key !== target.key" class="muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else-if="!loading" class="empty">暂无相互交易关系</div>
      <div v-if="loading" class="empty">正在生成交易矩阵…</div>
    </div>
    <footer v-if="cursorHistory.length || nextCursor" class="pagination">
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
const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const currentCursor = ref(null)
const cursorHistory = ref([])
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId || props.result.datasets[0]?.datasetId
const count = value => Number(value || 0).toLocaleString('zh-CN')
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const subjects = computed(() => {
  const map = new Map()
  rows.value.forEach(row => {
    if (row.subject_a_key) map.set(String(row.subject_a_key), String(row.subject_a || row.subject_a_key))
    if (row.subject_b_key) map.set(String(row.subject_b_key), String(row.subject_b || row.subject_b_key))
  })
  return Array.from(map, ([key, label]) => ({ key, label }))
})
const cells = computed(() => {
  const map = new Map()
  rows.value.forEach(row => {
    const a = String(row.subject_a_key || '')
    const b = String(row.subject_b_key || '')
    if (a && b) map.set([a, b].sort().join('|'), row)
  })
  return map
})
const cell = (a, b) => cells.value.get([String(a), String(b)].sort().join('|'))
const amounts = (sourceKey, row) => String(row.subject_a_key) === String(sourceKey)
  ? { outgoing: row.a_to_b_amount, incoming: row.b_to_a_amount }
  : { outgoing: row.b_to_a_amount, incoming: row.a_to_b_amount }
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openTransactionRows = async row => {
  let ids = rowIds(row)
  if (!ids.length && row?.drilldown_dataset_id && row?.drilldown_cursor) {
    const page = await props.resultSdk.queryDataset({ datasetId: row.drilldown_dataset_id, cursor: row.drilldown_cursor, limit: DRILLDOWN_LIMIT })
    ids = rowIds({ row_ids: (page.rows || []).map(item => item.row_id) })
  }
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '相互交易分析结果' })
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
  if (!cursorHistory.value.length || loading.value) return
  currentCursor.value = cursorHistory.value.pop() || null
  await loadPage(currentCursor.value)
}
onMounted(() => loadPage(null))
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-matrix { min-height: 100vh; color: #303133; background: #fff; font: 14px/1.5 Arial, sans-serif; }
.result-toolbar { display: flex; min-height: 54px; align-items: center; justify-content: space-between; padding: 10px 14px; border: 1px solid #dcdfe6; border-bottom: 0; background: #fafafa; }.result-toolbar div { display: flex; align-items: baseline; gap: 10px; }.result-toolbar strong { font-size: 16px; }.result-toolbar span { color: #909399; font-size: 12px; }
button { border: 0; background: transparent; color: #337ecc; cursor: pointer; }button:disabled { color: #c0c4cc; cursor: default; }.result-toolbar > button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; background: #fff; }
.matrix-shell { overflow: auto; border: 1px solid #dcdfe6; }.matrix { min-width: 900px; border-collapse: collapse; table-layout: fixed; }.matrix th, .matrix td { min-width: 190px; height: 104px; padding: 10px 12px; border-right: 1px solid #dcdfe6; border-bottom: 1px solid #dcdfe6; vertical-align: top; }.matrix thead th { position: sticky; top: 0; z-index: 3; height: 52px; background: #f5f7fa; text-align: center; }.matrix .row-head { position: sticky; left: 0; z-index: 2; min-width: 150px; width: 150px; background: #f5f7fa; vertical-align: middle; text-align: center; }.matrix-corner { left: 0; z-index: 4 !important; min-width: 150px !important; text-align: left !important; }.matrix-corner span, .matrix-corner small { display: block; }.matrix-corner span { text-align: right; }.matrix-corner small { color: #909399; }.matrix-cell span, .count-link { display: block; margin: 4px 0; white-space: nowrap; }.count-link { color: #337ecc; }.income { color: #529b2e; }.expense { color: #c45656; }.diagonal { background: repeating-linear-gradient(135deg, #f5f7fa, #f5f7fa 8px, #fafafa 8px, #fafafa 16px); }.muted { color: #c0c4cc; text-align: center; }.empty { padding: 64px; color: #909399; text-align: center; }
.pagination { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 14px; color: #606266; }.pagination button { min-height: 32px; padding: 0 14px; border: 1px solid #c0c4cc; background: #fff; }
</style>
