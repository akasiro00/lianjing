<template>
  <main class="legacy-collision-layout">
    <header class="result-toolbar">
      <div><strong>多人资金碰撞结果</strong><span>共 {{ totalRows.toLocaleString('zh-CN') }} 个碰撞分组</span></div>
      <button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button>
    </header>

    <nav class="collision-tabs">
      <button v-for="tab in tabs" :key="tab.value" type="button" :class="{ active: activeTab === tab.value }" @click="activeTab = tab.value"><span>{{ tab.label }}</span><strong>{{ tab.count }}</strong></button>
    </nav>

    <div class="table-shell">
      <table>
        <thead><tr><th class="sequence">序号</th><th>碰撞条件</th><th>碰撞关键值</th><th>涉及人员</th><th>涉及卡号</th><th class="number">人数</th><th class="number">交易笔数</th><th class="number">交易总额</th><th class="number">最大金额</th><th class="action">操作</th></tr></thead>
        <tbody>
          <tr v-for="(row, index) in visibleRows" :key="row.collision_type + '-' + row.collision_key + '-' + index">
            <td class="sequence">{{ index + 1 }}</td><td><span class="type-tag">{{ typeLabel(row.collision_type) }}</span></td><td><strong>{{ row.collision_key || '-' }}</strong></td>
            <td class="people">{{ row.involved_people || '-' }}</td><td class="cards">{{ row.cards || '-' }}</td><td class="number">{{ count(row.people_count) }}</td>
            <td class="number"><button class="link" type="button" @click="openTransactionRows(row)">{{ count(row.transaction_count) }}</button></td><td class="number amount">{{ money(row.total_amount) }}</td><td class="number">{{ money(row.max_amount) }}</td>
            <td class="action"><button class="link" type="button" @click="openTransactionRows(row)">查看</button></td>
          </tr>
          <tr v-if="!loading && visibleRows.length === 0"><td colspan="10" class="empty">当前碰撞类型暂无结果</td></tr>
        </tbody>
      </table>
    </div>
    <footer v-if="totalRows > 0" class="pagination">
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
const activeTab = ref('all')
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId || props.result.datasets[0]?.datasetId
const totalRows = computed(() => Number(props.result.summary?.materializedCount ?? props.result.summary?.matchedCount ?? rows.value.length))
const totalPages = computed(() => Math.ceil(totalRows.value / PAGE_SIZE))
const currentPage = computed(() => cursorHistory.value.length + 1)
const count = value => Number(value || 0).toLocaleString('zh-CN')
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const labels = { same_day_location: '同天同地点', same_counter: '同天同柜员号', same_day_amount: '同天同金额' }
const typeLabel = value => labels[value] || String(value || '其他碰撞')
const tabs = computed(() => {
  const map = new Map()
  rows.value.forEach(row => { const value = String(row.collision_type || 'other'); map.set(value, (map.get(value) || 0) + 1) })
  return [{ value: 'all', label: '全部碰撞', count: rows.value.length }, ...Array.from(map, ([value, count]) => ({ value, label: typeLabel(value), count }))]
})
const visibleRows = computed(() => activeTab.value === 'all' ? rows.value : rows.value.filter(row => String(row.collision_type || 'other') === activeTab.value))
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
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '多人资金碰撞分析结果' })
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
* { box-sizing: border-box; }
.legacy-collision-layout { min-height: 100vh; padding: 14px; color: #303133; background: #f7f8fa; font: 14px/1.5 Arial, sans-serif; }.result-toolbar { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border: 1px solid #dcdfe6; background: #fff; }.result-toolbar strong, .result-toolbar span { display: block; }.result-toolbar strong { font-size: 17px; }.result-toolbar span { color: #909399; font-size: 12px; }.result-toolbar button { padding: 6px 14px; border: 1px solid #337ecc; border-radius: 4px; color: #337ecc; background: #fff; cursor: pointer; }.collision-tabs { display: flex; overflow-x: auto; border: 1px solid #dcdfe6; border-top: 0; background: #fff; }.collision-tabs button { display: flex; min-width: 150px; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 14px; border: 0; border-right: 1px solid #ebeef5; background: #fff; color: #606266; cursor: pointer; }.collision-tabs button strong { display: grid; min-width: 24px; height: 22px; place-items: center; border-radius: 11px; background: #f0f2f5; font-size: 12px; }.collision-tabs button.active { box-shadow: inset 0 -3px #409eff; color: #337ecc; background: #ecf5ff; }.table-shell { overflow: auto; margin-top: 12px; border: 1px solid #dcdfe6; background: #fff; }table { width: 100%; min-width: 1280px; border-collapse: collapse; }th, td { padding: 9px 10px; border-right: 1px solid #ebeef5; border-bottom: 1px solid #ebeef5; text-align: left; white-space: nowrap; }th { position: sticky; top: 0; z-index: 2; background: #f5f7fa; color: #606266; }.sequence { width: 66px; text-align: center; }.number { text-align: right; font-variant-numeric: tabular-nums; }.type-tag { padding: 2px 7px; border-radius: 3px; color: #337ecc; background: #ecf5ff; }.people, .cards { max-width: 260px; overflow: hidden; text-overflow: ellipsis; }.amount { color: #c45656; }.action { position: sticky; right: 0; width: 68px; background: #fff; text-align: center; }.link { padding: 0; border: 0; background: transparent; color: #337ecc; cursor: pointer; }.empty { padding: 56px; color: #909399; text-align: center; }
.pagination { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 14px; color: #606266; }.pagination button { min-height: 32px; padding: 0 14px; border: 1px solid #c0c4cc; background: #fff; color: #337ecc; cursor: pointer; }.pagination button:disabled { color: #c0c4cc; cursor: default; }
</style>
