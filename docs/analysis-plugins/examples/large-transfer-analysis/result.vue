<template>
  <main class="large-transfer-result">
    <header>
      <div><span>命中流水</span><strong>{{ result.summary.matchedCount || 0 }}</strong></div>
      <div><span>合计金额</span><strong>{{ money(result.summary.totalAmount) }}</strong></div>
    </header>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>序号</th><th>交易时间</th><th>本方卡号</th><th>方向</th><th>金额</th><th>对方</th><th>摘要</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="row.row_id || index">
            <td>{{ index + 1 }}</td><td>{{ row.transaction_time || '-' }}</td><td>{{ row.card_number || '-' }}</td>
            <td>{{ row.debit_credit_flag || '-' }}</td><td class="amount">{{ money(row.amount) }}</td>
            <td>{{ row.opponent_name || row.opponent_account || '-' }}</td><td>{{ row.summary || '-' }}</td>
            <td><button type="button" @click="openRow(row)">查看</button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer v-if="nextCursor"><button type="button" @click="loadNext">加载更多</button></footer>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue'

const props = defineProps({
  result: { type: Object, required: true },
  resultSdk: { type: Object, required: true }
})
const rows = ref([])
const nextCursor = ref(null)
const datasetId = props.result.datasets.find(item => item.name === 'matches')?.datasetId
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const loadNext = async () => {
  if (!datasetId) return
  const page = await props.resultSdk.queryDataset({ datasetId, cursor: nextCursor.value, limit: 100 })
  rows.value.push(...(page.rows || []))
  nextCursor.value = page.nextCursor || null
}
const openRow = row => props.resultSdk.openTransactionRows({ rowIds: [row.row_id] })
onMounted(loadNext)
</script>

<style scoped>
* { box-sizing: border-box; }
.large-transfer-result { min-height: 100vh; padding: 16px; color: #303133; background: #fff; font: 14px/1.5 Arial, sans-serif; }
header { display: grid; grid-template-columns: repeat(2, minmax(160px, 1fr)); margin-bottom: 14px; border-block: 1px solid #e4e7ed; background: #fafafa; }
header div { padding: 12px 16px; } header span { display: block; color: #909399; } header strong { font-size: 22px; }
.table-wrap { overflow: auto; border: 1px solid #e4e7ed; } table { width: 100%; border-collapse: collapse; }
th, td { padding: 10px 12px; border-bottom: 1px solid #ebeef5; text-align: left; white-space: nowrap; }
th { background: #f5f7fa; color: #606266; } .amount { text-align: right; font-weight: 600; }
button { padding: 0; border: 0; color: #409eff; background: transparent; cursor: pointer; } footer { padding: 12px; text-align: center; }
@media (max-width: 640px) { .large-transfer-result { padding: 8px; } header { grid-template-columns: 1fr; } }
</style>
