<template>
  <main class="legacy-large-transfer-table">
    <header class="result-toolbar">
      <div class="summary"><span>命中流水 <strong>{{ count(result.summary?.matchedCount || 0) }}</strong></span><span>合计金额 <strong>{{ formatMoney(result.summary?.totalAmount) }}</strong></span></div>
      <div class="toolbar-actions"><button type="button" :disabled="selectedRows.length === 0" @click="openSelected">查看所选</button><button type="button" :disabled="!datasetId" @click="exportDataset">导出结果</button></div>
    </header>

    <nav class="type-tabs">
      <button v-for="tab in tabs" :key="tab.value" type="button" :class="{ active: activeType === tab.value }" @click="activeType = tab.value">{{ tab.label }}<span>{{ tab.count }}</span></button>
    </nav>

    <div class="table-shell">
      <table>
        <thead><tr><th class="check"><input type="checkbox" :checked="pageSelected" @change="togglePage"></th><th class="sequence">序号</th><th>类型</th><th>本方户名</th><th>本方卡号</th><th>交易时间</th><th>方向</th><th class="number">交易金额</th><th>对方信息</th><th class="summary-col">摘要</th><th class="action">操作</th></tr></thead>
        <tbody>
          <tr v-for="(row, index) in visibleRows" :key="rowKey(row, index)" :class="{ selected: selected.has(rowKey(row, index)) }">
            <td class="check"><input type="checkbox" :checked="selected.has(rowKey(row, index))" @change="toggleRow(row, index)"></td><td class="sequence">{{ row.index || pageIndex * pageSize + index + 1 }}</td>
            <td><span class="type-tag">{{ row.type || '-' }}</span></td><td>{{ row.account_name || '-' }}</td><td>{{ row.card_number || '-' }}</td><td>{{ row.transaction_time || '-' }}</td>
            <td><span class="direction" :class="directionClass(row.direction)">{{ row.direction || '-' }}</span></td><td class="number amount">{{ formatMoney(row.amount) }}</td><td>{{ row.opponent || '-' }}</td><td class="summary-col">{{ row.summary || '-' }}</td>
            <td class="action"><button class="link" type="button" @click="openTransactionRows(row)">查看</button></td>
          </tr>
          <tr v-if="!loading && visibleRows.length === 0"><td colspan="11" class="empty">当前类型暂无命中流水</td></tr>
        </tbody>
      </table>
    </div>

    <footer class="pagination">
      <span>每页 {{ pageSize }} 条</span><button type="button" :disabled="pageIndex === 0 || loading" @click="previousPage">上一页</button><strong>第 {{ pageIndex + 1 }} / {{ estimatedPages }} 页</strong><button type="button" :disabled="!hasNext || loading" @click="nextPage">下一页</button>
    </footer>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const pageSize = 50
const pages = ref([])
const cursors = ref([null])
const pageIndex = ref(0)
const loading = ref(false)
const selected = ref(new Set())
const activeType = ref('all')
const datasetId = props.result.datasets.find(item => item.name === 'matches')?.datasetId || props.result.datasets[0]?.datasetId
const count = value => Number(value || 0).toLocaleString('zh-CN')
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const formatMoney = money
const currentRows = computed(() => pages.value[pageIndex.value] || [])
const tabs = computed(() => {
  const map = new Map()
  currentRows.value.forEach(row => { const value = String(row.type || '其他'); map.set(value, (map.get(value) || 0) + 1) })
  return [{ value: 'all', label: '全部', count: currentRows.value.length }, ...Array.from(map, ([value, count]) => ({ value, label: value, count }))]
})
const visibleRows = computed(() => activeType.value === 'all' ? currentRows.value : currentRows.value.filter(row => String(row.type || '其他') === activeType.value))
const hasNext = computed(() => cursors.value[pageIndex.value + 1] !== null && cursors.value[pageIndex.value + 1] !== undefined)
const estimatedPages = computed(() => Math.max(pageIndex.value + 1, Math.ceil(Number(props.result.summary?.matchedCount || currentRows.value.length) / pageSize)))
const rowKey = (row, index) => String(row.row_id ?? `${pageIndex.value}-${index}`)
const directionClass = value => /出|支|借|取|debit|out/i.test(String(value || '')) ? 'expense' : 'income'
const rowIds = row => row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
const selectedRows = computed(() => pages.value.flat().filter((row, index) => selected.value.has(String(row.row_id ?? index))))
const pageSelected = computed(() => visibleRows.value.length > 0 && visibleRows.value.every((row, index) => selected.value.has(rowKey(row, index))))
const toggleRow = (row, index) => { const key = rowKey(row, index); const next = new Set(selected.value); next.has(key) ? next.delete(key) : next.add(key); selected.value = next }
const togglePage = () => {
  const next = new Set(selected.value)
  visibleRows.value.forEach((row, index) => { const key = rowKey(row, index); pageSelected.value ? next.delete(key) : next.add(key) })
  selected.value = next
}
const openTransactionRows = async row => { const ids = rowIds(row); if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids }) }
const openSelected = async () => {
  const ids = Array.from(new Set(selectedRows.value.flatMap(rowIds))).slice(0, 200)
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: '大额转账存取分析结果' })
const loadPage = async index => {
  if (!datasetId || loading.value || pages.value[index]) return
  const cursor = cursors.value[index]
  if (cursor === undefined) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor, limit: pageSize })
    const nextPages = pages.value.slice(); nextPages[index] = page.rows || []; pages.value = nextPages
    const nextCursors = cursors.value.slice(); nextCursors[index + 1] = page.nextCursor || null; cursors.value = nextCursors
    activeType.value = 'all'
  } finally { loading.value = false }
}
const nextPage = async () => { if (!hasNext.value) return; pageIndex.value += 1; await loadPage(pageIndex.value) }
const previousPage = () => { if (pageIndex.value > 0) { pageIndex.value -= 1; activeType.value = 'all' } }
onMounted(() => loadPage(0))
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-large-transfer-table { min-height: 100vh; color: #303133; background: #fff; font: 13px/1.45 Arial, sans-serif; }.result-toolbar { display: flex; min-height: 52px; align-items: center; justify-content: space-between; padding: 8px 12px; border: 1px solid #dcdfe6; border-bottom: 0; background: #fafafa; }.summary { display: flex; gap: 24px; color: #606266; }.summary strong { margin-left: 5px; color: #303133; font-size: 16px; }.toolbar-actions { display: flex; gap: 8px; }.result-toolbar button, .pagination button { padding: 5px 12px; border: 1px solid #c6e2ff; border-radius: 3px; color: #337ecc; background: #fff; cursor: pointer; }.result-toolbar button:disabled, .pagination button:disabled { border-color: #ebeef5; color: #c0c4cc; cursor: default; }.type-tabs { display: flex; border: 1px solid #dcdfe6; border-bottom: 0; background: #fff; }.type-tabs button { display: flex; min-width: 110px; justify-content: center; gap: 8px; padding: 9px 12px; border: 0; border-right: 1px solid #ebeef5; background: #fff; color: #606266; cursor: pointer; }.type-tabs button span { padding: 0 6px; border-radius: 9px; background: #f0f2f5; font-size: 11px; }.type-tabs button.active { box-shadow: inset 0 -3px #409eff; color: #337ecc; background: #ecf5ff; }.table-shell { overflow: auto; border: 1px solid #dcdfe6; }table { width: 100%; min-width: 1500px; border-collapse: collapse; }th, td { padding: 8px 9px; border-right: 1px solid #ebeef5; border-bottom: 1px solid #ebeef5; text-align: left; white-space: nowrap; }th { position: sticky; top: 0; z-index: 3; color: #606266; background: #f5f7fa; }.check { width: 42px; text-align: center; }.sequence { width: 58px; text-align: center; }.number { text-align: right; font-variant-numeric: tabular-nums; }.type-tag { padding: 2px 6px; border-radius: 3px; color: #337ecc; background: #ecf5ff; }.direction { font-weight: 600; }.income { color: #529b2e; }.expense { color: #c45656; }.amount { color: #c45656; font-weight: 600; }.summary-col { max-width: 260px; overflow: hidden; text-overflow: ellipsis; }.action { position: sticky; right: 0; width: 66px; background: #fff; text-align: center; }.selected td { background: #ecf5ff; }.selected .action { background: #ecf5ff; }.link { padding: 0; border: 0; background: transparent; color: #337ecc; cursor: pointer; }.empty { padding: 56px; color: #909399; text-align: center; }.pagination { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 10px 12px; border: 1px solid #dcdfe6; border-top: 0; color: #606266; }.pagination strong { font-weight: 500; }
</style>
