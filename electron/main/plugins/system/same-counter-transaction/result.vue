<template>
  <main class="legacy-detail-table">
    <header class="result-toolbar">
      <div>
        <strong>同柜台交易明细</strong>
        <span>共 {{ totalRows.toLocaleString('zh-CN') }} 组命中记录</span>
      </div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <div class="table-shell">
      <table>
        <thead>
          <tr>
            <th class="sequence">序号</th><th>柜员/终端</th><th>交易网点</th><th>交易时间范围</th>
            <th class="participants">涉及对象/卡</th><th class="number">交易笔数</th>
            <th class="number">交易金额</th><th class="action">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="row.counter_code + '-' + index">
            <td class="sequence">{{ pageStart + index + 1 }}</td>
            <td><strong>{{ row.counter_code || '-' }}</strong></td>
            <td>{{ row.outlet_name || '-' }}</td>
            <td>{{ row.time_range || '-' }}</td>
            <td class="participants">{{ row.participants || '-' }}</td>
            <td class="number">
              <button class="link" type="button" @click="openTransactionRows(row)">{{ number(row.transaction_count) }}</button>
            </td>
            <td class="number amount">{{ money(row.total_amount) }}</td>
            <td class="action"><button class="link" type="button" @click="openTransactionRows(row)">查看</button></td>
          </tr>
          <tr v-if="!loading && rows.length === 0"><td colspan="8" class="empty">暂无同柜台交易记录</td></tr>
        </tbody>
      </table>
      <div v-if="loading" class="loading">正在加载分析结果…</div>
    </div>
    <footer v-if="totalRows > 0" class="load-more">
      <button type="button" :disabled="loading || cursorHistory.length === 0" @click="loadPrevious">上一页</button>
      <span>第 {{ currentPage }} / {{ totalPages }} 页 · 共 {{ totalRows.toLocaleString('zh-CN') }} 条</span>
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
const totalPages = computed(() => Math.ceil(totalRows.value / PAGE_SIZE))
const currentPage = computed(() => cursorHistory.value.length + 1)
const pageStart = computed(() => cursorHistory.value.length * PAGE_SIZE)
const number = value => Number(value || 0).toLocaleString('zh-CN')
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openTransactionRows = async row => {
  let ids = rowIds(row)
  if (!ids.length && row?.drilldown_dataset_id && row?.drilldown_cursor) {
    const response = await props.resultSdk.queryDataset({ datasetId: row.drilldown_dataset_id, cursor: row.drilldown_cursor, limit: DRILLDOWN_LIMIT })
    ids = rowIds({ row_ids: (response.rows || []).map(item => item.row_id) })
  }
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '同柜台交易分析结果' })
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
.legacy-detail-table { min-height: 100vh; color: #303133; background: #fff; font: 14px/1.5 Arial, sans-serif; }
.result-toolbar { display: flex; min-height: 56px; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 14px; border: 1px solid #dcdfe6; border-bottom: 0; background: #fafafa; }
.result-toolbar div { display: flex; align-items: baseline; gap: 12px; }.result-toolbar strong { font-size: 16px; }.result-toolbar span { color: #909399; font-size: 12px; }
button { border: 0; background: transparent; color: #337ecc; cursor: pointer; }button:disabled { color: #c0c4cc; cursor: default; }
.result-toolbar > button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; background: #fff; }
.table-shell { position: relative; overflow: auto; border: 1px solid #dcdfe6; }table { width: 100%; min-width: 1120px; border-collapse: collapse; }
th, td { padding: 10px 12px; border-right: 1px solid #ebeef5; border-bottom: 1px solid #ebeef5; text-align: left; white-space: nowrap; }
th { position: sticky; top: 0; z-index: 2; color: #606266; background: #f5f7fa; font-weight: 600; }.sequence { width: 66px; text-align: center; }.number { text-align: right; font-variant-numeric: tabular-nums; }.participants { max-width: 320px; overflow: hidden; text-overflow: ellipsis; }.amount { color: #c45656; }
.action { position: sticky; right: 0; z-index: 1; width: 74px; border-left: 1px solid #ebeef5; background: #fff; text-align: center; }th.action { z-index: 3; background: #f5f7fa; }.link:hover { text-decoration: underline; }
.empty, .loading { padding: 48px; color: #909399; text-align: center; }.loading { position: absolute; inset: 42px 0 0; background: rgba(255,255,255,.76); }
.load-more { padding: 12px; border: 1px solid #dcdfe6; border-top: 0; text-align: center; }.load-more button { padding: 6px 20px; border: 1px solid #c6e2ff; border-radius: 4px; background: #fff; }
</style>
