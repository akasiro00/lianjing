
<template>
  <main class="relation-result">
    <header class="summary-card">
      <span>{{ title }}</span>
      <strong>{{ matchedRows.toLocaleString('zh-CN') }}</strong>
      <small>{{ result.summary?.matchedCountIsLowerBound ? '条以上命中' : '条分析结果' }}</small>
      <small v-if="result.summary?.truncated" class="truncated">可分页浏览前 {{ totalRows.toLocaleString('zh-CN') }} 条</small>
    </header>

    <section v-if="mode === 'mutual'" class="matrix-wrap">
      <table class="matrix">
        <thead><tr><th>本方 / 对方</th><th v-for="target in subjects" :key="target.key">{{ target.label }}</th></tr></thead>
        <tbody><tr v-for="source in subjects" :key="source.key">
          <th>{{ source.label }}</th>
          <td v-for="target in subjects" :key="target.key" :class="{ diagonal: source.key === target.key }">
            <template v-if="source.key !== target.key && matrixCell(source.key, target.key)">
              <button class="count-link" type="button" @click="openDetail(matrixCell(source.key, target.key))">
                {{ matrixCell(source.key, target.key).transaction_count }} 笔 · 查看
              </button>
              <span>{{ source.label }} 转出 {{ formatMoney(directionalAmount(matrixCell(source.key, target.key), source.key)) }}</span>
              <span>{{ target.label }} 转出 {{ formatMoney(directionalAmount(matrixCell(source.key, target.key), target.key)) }}</span>
            </template>
            <span v-else-if="source.key !== target.key" class="muted">-</span>
          </td>
        </tr></tbody>
      </table>
    </section>

    <section v-else-if="mode === 'common_feature'" class="feature-groups">
      <article v-for="group in commonGroups" :key="group.value" class="feature-card">
        <header><span>共同交易对象</span><strong>{{ group.value }}</strong><small>关联 {{ group.rows.length }} 张本方卡</small></header>
        <div class="table-wrap"><table>
          <thead><tr><th class="sequence">序号</th><th>本方名称</th><th>本方卡号</th><th class="right">交易次数</th><th class="right">交易金额</th><th class="action">操作</th></tr></thead>
          <tbody><tr v-for="(row, index) in group.rows" :key="row.card_number">
            <td class="sequence">{{ index + 1 }}</td><td>{{ row.subject_name || '-' }}</td><td>{{ row.card_number || '-' }}</td>
            <td class="right">{{ Number(row.transaction_count || 0).toLocaleString('zh-CN') }}</td>
            <td class="right">{{ formatMoney(row.total_amount) }}</td>
            <td class="action"><button type="button" @click="openDetail(row)">查看</button></td>
          </tr></tbody>
        </table></div>
      </article>
    </section>

    <section v-else class="table-wrap cash-table"><table>
      <thead><tr><th class="sequence">序号</th><th>关联类型</th><th>转出信息</th><th class="right">转出金额</th><th>转出对方</th><th>取现信息</th><th class="right">取现金额</th><th>时间差</th><th class="right">金额差</th><th>置信度</th><th>风险分</th><th>识别依据</th><th class="action">操作</th></tr></thead>
      <tbody><tr v-for="(row, index) in rows" :key="index">
        <td class="sequence">{{ (currentPage - 1) * PAGE_SIZE + index + 1 }}</td><td>{{ row.relation_type }}</td>
        <td><strong>{{ row.transfer_subject || '-' }}</strong><small>{{ row.transfer_card || '-' }}</small><small>{{ formatDate(row.transfer_time) }}</small></td>
        <td class="right expense">{{ formatMoney(row.transfer_amount) }}</td><td>{{ row.transfer_opponent || '-' }}</td>
        <td><strong>{{ row.cash_subject || '-' }}</strong><small>{{ row.cash_card || '-' }}</small><small>{{ formatDate(row.cash_time) }}</small></td>
        <td class="right income">{{ formatMoney(row.cash_amount) }}</td><td>{{ row.time_diff_minutes }} 分钟</td>
        <td class="right">{{ formatMoney(row.amount_diff) }}</td><td><span class="confidence">{{ confidenceLabel(row.confidence) }}</span></td>
        <td><strong class="risk">{{ row.risk_score }}</strong></td><td>{{ row.reason || '-' }}</td>
        <td class="action"><button type="button" @click="openDetail(row)">查看</button></td>
      </tr></tbody>
    </table></section>

    <div v-if="!loading && rows.length === 0" class="empty">暂无分析结果</div>
    <div v-if="loading" class="empty">正在加载结果…</div>
    <footer v-if="totalRows > 0" class="pagination">
      <button type="button" :disabled="loading || currentPage <= 1" @click="loadPrevious">上一页</button>
      <span>第 {{ currentPage }} / {{ totalPages }} 页 · 共 {{ totalRows.toLocaleString('zh-CN') }} 条</span>
      <button type="button" :disabled="loading || !nextCursor" @click="loadNext">下一页</button>
    </footer>
  </main>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const mode = "cash_relation"
const titles = { mutual: '相互交易关系矩阵', common_feature: '共同交易特征', cash_relation: '取现关联线索' }
const title = titles[mode]
const PAGE_SIZE = 50
const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const cursorHistory = ref([null])
const currentPage = ref(1)
const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId
const matchedRows = computed(() => Number(props.result.summary?.matchedCount ?? rows.value.length))
const totalRows = computed(() => Number(props.result.summary?.materializedCount ?? props.result.summary?.matchedCount ?? rows.value.length))
const totalPages = computed(() => Math.ceil(totalRows.value / PAGE_SIZE))
const formatMoney = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const formatDate = value => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value || '-') : date.toLocaleString('zh-CN')
}
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openDetail = async row => {
  const ids = rowIds(row)
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const subjects = computed(() => {
  const values = new Map()
  rows.value.forEach(row => {
    values.set(String(row.subject_a_key), { key: String(row.subject_a_key), label: row.subject_a || row.subject_a_key })
    values.set(String(row.subject_b_key), { key: String(row.subject_b_key), label: row.subject_b || row.subject_b_key })
  })
  return Array.from(values.values())
})
const matrixCell = (source, target) => rows.value.find(row => (
  (String(row.subject_a_key) === source && String(row.subject_b_key) === target)
  || (String(row.subject_a_key) === target && String(row.subject_b_key) === source)
))
const directionalAmount = (row, source) => String(row.subject_a_key) === source ? row.a_to_b_amount : row.b_to_a_amount
const confidenceLabel = value => ({ high: '高', medium: '中', low: '低' }[value] || value || '-')
const commonGroups = computed(() => {
  const values = new Map()
  rows.value.forEach(row => {
    const key = String(row.common_value || '-')
    if (!values.has(key)) values.set(key, { value: key, rows: [] })
    values.get(key).rows.push(row)
  })
  return Array.from(values.values())
})
const loadRows = async pageNumber => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const cursor = cursorHistory.value[pageNumber - 1] || null
    const page = await props.resultSdk.queryDataset({ datasetId, cursor, limit: PAGE_SIZE })
    rows.value = page.rows || []
    nextCursor.value = page.nextCursor || null
    currentPage.value = pageNumber
    if (nextCursor.value) cursorHistory.value[pageNumber] = nextCursor.value
  } finally { loading.value = false }
}
const loadPrevious = () => loadRows(Math.max(1, currentPage.value - 1))
const loadNext = () => nextCursor.value && loadRows(currentPage.value + 1)
onMounted(() => loadRows(1))
</script>
<style scoped>
* { box-sizing: border-box; }
.relation-result { min-height: 100vh; padding: 16px; color: #303133; background: #f5f7fa; font: 14px/1.5 Arial, sans-serif; }
.summary-card { display: flex; align-items: baseline; gap: 10px; margin-bottom: 14px; padding: 14px 18px; border: 1px solid #e4e7ed; border-radius: 8px; background: #fff; }
.summary-card span { color: #606266; font-weight: 600; }.summary-card strong { color: #409eff; font-size: 24px; }.summary-card small { color: #909399; }
.summary-card .truncated { color: #e6a23c; }
.table-wrap, .matrix-wrap { overflow: auto; border: 1px solid #e4e7ed; border-radius: 6px; background: #fff; }
table { width: 100%; border-collapse: collapse; } th, td { padding: 10px 12px; border: 1px solid #ebeef5; text-align: left; white-space: nowrap; }
th { background: #f5f7fa; color: #606266; } td small, td span { display: block; color: #909399; } td strong { display: block; }
.matrix th, .matrix td { min-width: 170px; }.matrix th:first-child { position: sticky; left: 0; z-index: 1; }.matrix .diagonal { background: #fafafa; }
.count-link, .action button { padding: 0; border: 0; background: transparent; color: #409eff; cursor: pointer; }.count-link { margin-bottom: 6px; font-weight: 600; }
.feature-groups { display: grid; gap: 12px; }.feature-card { overflow: hidden; border: 1px solid #e4e7ed; border-radius: 8px; background: #fff; }
.feature-card > header { display: flex; gap: 12px; align-items: baseline; padding: 12px 14px; border-bottom: 1px solid #ebeef5; }.feature-card > header span, .feature-card > header small { color: #909399; }
.right { text-align: right; }.sequence { width: 68px; text-align: center; }.action { position: sticky; right: 0; width: 76px; background: #fff; text-align: center; }
th.action { background: #f5f7fa; }.cash-table { max-height: calc(100vh - 110px); }.expense { color: #f56c6c; }.income { color: #67c23a; }
.confidence { display: inline-block; padding: 2px 8px; border-radius: 10px; color: #e6a23c; background: #fdf6ec; }.risk { color: #f56c6c; }.muted, .empty { color: #909399; }
.empty { padding: 48px; text-align: center; }
.pagination { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 12px 0 0; color: #909399; }
.pagination button { padding: 5px 12px; border: 1px solid #dcdfe6; border-radius: 4px; color: #606266; background: #fff; cursor: pointer; }
.pagination button:disabled { color: #c0c4cc; cursor: not-allowed; }
@media (max-width: 640px) { .relation-result { padding: 8px; }.summary-card { margin-bottom: 8px; }.cash-table { max-height: none; } }
</style>
