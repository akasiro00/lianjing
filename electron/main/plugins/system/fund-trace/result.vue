<template>
  <main class="legacy-fund-trace">
    <header class="result-toolbar">
      <div><strong>资金溯源路径</strong><span>共识别 {{ totalRows }} 条资金链路</span></div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <section class="trace-list">
      <article v-for="(row, index) in rows" :key="row.index || index" class="trace-card">
        <header><span>路径 {{ row.index || (currentPage - 1) * PAGE_SIZE + index + 1 }}</span><strong>{{ row.path_text || `${row.source || '未知来源'} → ${row.via_account || '中转账户'} → ${row.target || '未知去向'}` }}</strong><em :class="confidenceClass(row.confidence)">置信度 {{ row.confidence ?? '-' }}</em></header>
        <div class="trace-path">
          <div class="node source"><small>资金来源</small><strong>{{ row.source || '未知来源' }}</strong><span>{{ row.in_time || '-' }}</span></div>
          <div class="edge"><b>{{ money(row.in_amount) }}</b><span>流入</span><i>→</i></div>
          <div class="node center"><small>中转账户</small><strong>{{ row.via_account || '-' }}</strong><span>间隔 {{ row.time_gap || '-' }}</span></div>
          <div class="edge"><b>{{ money(row.out_amount) }}</b><span>流出 · 覆盖率 {{ ratio(row.ratio) }}</span><i>→</i></div>
          <div class="node target"><small>资金去向</small><strong>{{ row.target || '未知去向' }}</strong><span>{{ row.out_time || '-' }}</span></div>
          <button type="button" @click="openTransactionRows(row)">查看流水</button>
        </div>
      </article>
      <div v-if="loading" class="empty">正在加载...</div>
      <div v-if="!loading && rows.length === 0" class="empty">暂无资金溯源路径</div>
    </section>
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
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId || props.result.datasets[0]?.datasetId
const totalRows = computed(() => {
  const matchedCount = Number(props.result?.summary?.matchedCount)
  if (Number.isFinite(matchedCount) && matchedCount >= 0) return matchedCount
  return (currentPage.value - 1) * PAGE_SIZE + rows.value.length + (nextCursor.value ? 1 : 0)
})
const totalPages = computed(() => Math.max(1, Math.ceil(totalRows.value / PAGE_SIZE)))
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const ratio = value => { const number = Number(value); return Number.isFinite(number) ? `${(number * (number <= 1 ? 100 : 1)).toFixed(2)}%` : '-' }
const confidenceClass = value => Number(value || 0) >= 80 ? 'high' : (Number(value || 0) >= 60 ? 'medium' : 'low')
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openTransactionRows = async row => { const ids = rowIds(row); if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids }) }
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '资金溯源分析结果' })
const loadPage = async (pageNumber, cursor) => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor, limit: PAGE_SIZE })
    rows.value = page.rows || []
    currentPage.value = pageNumber
    nextCursor.value = page.nextCursor || null
    pageCursors.value[pageNumber] = nextCursor.value
  }
  finally { loading.value = false }
}
const previousPage = () => currentPage.value > 1
  && loadPage(currentPage.value - 1, pageCursors.value[currentPage.value - 2] || null)
const nextPage = () => nextCursor.value
  && loadPage(currentPage.value + 1, nextCursor.value)
onMounted(() => loadPage(1, null))
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-fund-trace { min-height: 100vh; padding: 14px; color: #303133; background: #f7f8fa; font: 14px/1.5 Arial, sans-serif; }.result-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; padding: 12px 14px; border: 1px solid #dcdfe6; background: #fff; }.result-toolbar strong, .result-toolbar span { display: block; }.result-toolbar strong { font-size: 17px; }.result-toolbar span { color: #909399; font-size: 12px; }.result-toolbar button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; color: #337ecc; background: #fff; cursor: pointer; }.trace-list { display: grid; gap: 12px; }.trace-card { contain: layout paint style; content-visibility: auto; contain-intrinsic-size: 0 150px; border: 1px solid #dcdfe6; background: #fff; }.trace-card > header { display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #ebeef5; background: #fafafa; }.trace-card > header span { color: #909399; }.trace-card > header strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.trace-card > header em { padding: 2px 8px; border-radius: 10px; font-size: 12px; font-style: normal; }.high { color: #529b2e; background: #f0f9eb; }.medium { color: #b88230; background: #fdf6ec; }.low { color: #c45656; background: #fef0f0; }
.trace-path { display: grid; grid-template-columns: minmax(160px, 1fr) minmax(120px, .7fr) minmax(180px, 1fr) minmax(120px, .7fr) minmax(160px, 1fr) 76px; align-items: center; gap: 10px; padding: 20px 14px; overflow-x: auto; }.node { min-width: 160px; padding: 12px; border: 1px solid #c6e2ff; border-radius: 6px; background: #ecf5ff; text-align: center; }.node small, .node strong, .node span { display: block; }.node small, .node span { color: #909399; font-size: 12px; }.node strong { margin: 4px 0; }.center { border-color: #b3e19d; background: #f0f9eb; }.target { border-color: #fab6b6; background: #fef0f0; }.edge { position: relative; min-width: 120px; text-align: center; }.edge b, .edge span { display: block; }.edge b { color: #337ecc; font-variant-numeric: tabular-nums; }.edge span { color: #909399; font-size: 12px; }.edge i { display: block; margin-top: 5px; color: #409eff; font-size: 24px; font-style: normal; }.trace-path > button { padding: 5px 8px; border: 0; background: transparent; color: #337ecc; cursor: pointer; white-space: nowrap; }.empty { padding: 64px; color: #909399; background: #fff; text-align: center; }
.server-pagination { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; min-height: 46px; margin-top: 12px; padding: 7px 12px; border: 1px solid #dcdfe6; background: #fff; color: #606266; }.server-pagination > div { display: flex; align-items: center; gap: 10px; }.server-pagination > span:last-child { text-align: right; }.server-pagination strong { min-width: 88px; text-align: center; font-weight: 500; }.server-pagination button { padding: 5px 10px; border: 1px solid #c6e2ff; border-radius: 3px; background: #fff; color: #337ecc; cursor: pointer; }.server-pagination button:disabled { border-color: #ebeef5; color: #c0c4cc; cursor: default; }
</style>
