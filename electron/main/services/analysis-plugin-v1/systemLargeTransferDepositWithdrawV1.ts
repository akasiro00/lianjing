import type { AnalysisPluginV1Package } from '../../../common/analysisPluginV1';

export const largeTransferDepositWithdrawV1: AnalysisPluginV1Package = {
    schemaVersion: 'analysis-plugin/v1',
    packageVersion: '1.0.0',
    manifest: {
        id: 'large_transfer_deposit_withdraw',
        name: '大额转账存取分析',
        description: '按选中银行卡或账号筛选大额转账、存款和取款流水。',
        category: 'analysis-center',
        scope: {
            subjectTypes: ['person', 'company', 'bankCard'],
            allowGlobal: false,
            minSelections: 1,
            maxSelections: 500,
        },
        capabilities: {
            data: {
                bank: {
                    requiredFields: ['id', 'transaction_time', 'amount'],
                    optionalFields: [
                        'account_name', 'card_number', 'account', 'bank_name',
                        'debit_credit_flag', 'transaction_type',
                        'opponent_name', 'opponent_account', 'opponent_card_number',
                        'summary', 'remark',
                    ],
                },
            },
            resultActions: ['queryDataset', 'openTransactionRows', 'exportDataset'],
        },
        params: [
            {
                key: 'amountThreshold',
                label: '交易金额阈值',
                type: 'number',
                required: true,
                default: 10000,
                min: 0,
                max: 100000000,
                step: 1000,
            },
            {
                key: 'mode',
                label: '分析类型',
                type: 'select',
                required: true,
                default: 'all',
                options: [
                    { label: '全部', value: 'all' },
                    { label: '转账', value: 'transfer' },
                    { label: '存款', value: 'deposit' },
                    { label: '取款', value: 'withdraw' },
                ],
            },
        ],
        budget: {
            maxDurationMs: 120000,
            maxQueries: 1000,
            maxRowsRead: 1000000,
            maxResultRows: 100000,
            maxMemoryMb: 256,
            maxTempStorageMb: 256,
        },
        result: {
            mode: 'vue',
            entry: 'result.vue',
        },
    },
    files: {
        'algorithm.js': `
const text = (value) => String(value ?? '').trim();
const amount = (value) => {
  const parsed = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
};
const direction = (row) => {
  const flag = text(row.debit_credit_flag || row.transaction_type || row.direction).toLowerCase();
  if (['d', 'debit', 'dr'].includes(flag)) return '出';
  if (['c', 'credit', 'cr'].includes(flag)) return '进';
  if (['出', '支', '借', '取', '消费', '转出', 'debit'].some((item) => flag.includes(item))) return '出';
  if (['入', '进', '贷', '存', '收入', '转入', 'credit'].some((item) => flag.includes(item))) return '进';
  return Number(row.amount) < 0 ? '出' : '进';
};
const classify = (row) => {
  const content = text(row.summary) + ' ' + text(row.remark) + ' ' + text(row.debit_credit_flag) + ' ' + text(row.transaction_type);
  if (/取现|取款|ATM取|现金支取/.test(content)) return 'withdraw';
  if (/存现|存款|现金存入|柜台存/.test(content)) return 'deposit';
  return 'transfer';
};

module.exports = {
  run(input) {
    const params = input.params || {};
    const threshold = Math.max(0, Number(params.amountThreshold || 0));
    const mode = text(params.mode || 'all');
    const dataset = sdk.output.createDataset({
      name: 'matches',
      label: '大额转账存取明细',
      columns: [
        { key: 'index', label: '序号', type: 'number' },
        { key: 'type', label: '类型', type: 'text' },
        { key: 'account_name', label: '本方户名', type: 'text' },
        { key: 'card_number', label: '本方卡号', type: 'text' },
        { key: 'transaction_time', label: '交易时间', type: 'datetime' },
        { key: 'direction', label: '借贷标志', type: 'text' },
        { key: 'amount', label: '交易金额', type: 'currency' },
        { key: 'opponent', label: '对方信息', type: 'text' },
        { key: 'summary', label: '交易摘要', type: 'text' },
        { key: 'row_id', label: '流水 ID', type: 'number' }
      ]
    });
    let cursor = null;
    let index = 0;
    let matched = 0;
    let totalAmount = 0;
    do {
      const page = sdk.data.queryPage({
        dataType: 'bank',
        fields: ['id', 'transaction_time', 'amount', 'account_name', 'card_number', 'account', 'bank_name', 'debit_credit_flag', 'transaction_type', 'opponent_name', 'opponent_account', 'opponent_card_number', 'summary', 'remark'],
        where: [{ field: 'amount', op: 'gte', value: threshold }],
        sort: [{ field: 'id', direction: 'asc' }],
        cursor: cursor,
        limit: 100
      });
      const outputRows = [];
      page.rows.forEach((row) => {
        const value = amount(row.amount);
        const category = classify(row);
        if (value < threshold || (mode !== 'all' && category !== mode)) return;
        index += 1;
        matched += 1;
        totalAmount += value;
        outputRows.push({
          index: index,
          type: category === 'withdraw' ? '取款' : category === 'deposit' ? '存款' : '转账',
          account_name: text(row.account_name),
          card_number: text(row.card_number || row.account),
          transaction_time: text(row.transaction_time),
          direction: direction(row),
          amount: Number(value.toFixed(2)),
          opponent: text(row.opponent_name || row.opponent_account || row.opponent_card_number),
          summary: text(row.summary || row.remark),
          row_id: row.id
        });
      });
      if (outputRows.length > 0) sdk.output.appendPage({ datasetId: dataset.datasetId, rows: outputRows });
      cursor = page.nextCursor;
      sdk.progress.report({ percent: cursor ? 50 : 100, message: '正在扫描银行流水' });
      if (sdk.progress.isCancelled()) throw new Error('analysis cancelled');
    } while (cursor);
    return {
      summary: { matchedCount: matched, totalAmount: Number(totalAmount.toFixed(2)) },
      datasets: [dataset]
    };
  }
};
`,
        'result.vue': `
<template>
  <main class="analysis-result">
    <header class="result-header">
      <div><span>命中流水</span><strong>{{ result.summary.matchedCount || 0 }}</strong></div>
      <div><span>合计金额</span><strong>{{ formatMoney(result.summary.totalAmount) }}</strong></div>
    </header>
    <div class="table-wrap">
      <table>
        <thead><tr><th>序号</th><th>类型</th><th>本方户名</th><th>本方卡号</th><th>交易时间</th><th>方向</th><th class="number">金额</th><th>对方信息</th><th>摘要</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.row_id">
            <td>{{ row.index }}</td><td>{{ row.type }}</td><td>{{ row.account_name }}</td><td>{{ row.card_number }}</td>
            <td>{{ row.transaction_time }}</td><td>{{ row.direction }}</td><td class="number">{{ formatMoney(row.amount) }}</td>
            <td>{{ row.opponent }}</td><td>{{ row.summary }}</td>
          </tr>
          <tr v-if="!loading && rows.length === 0"><td colspan="9" class="empty">暂无命中流水</td></tr>
        </tbody>
      </table>
    </div>
    <footer v-if="nextCursor"><button type="button" :disabled="loading" @click="loadNext">{{ loading ? '加载中' : '加载更多' }}</button></footer>
  </main>
</template>
<script setup>
import { onMounted, ref } from 'vue'
const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const rows = ref([])
const nextCursor = ref(null)
const loading = ref(false)
const datasetId = props.result.datasets[0]?.datasetId
const formatMoney = (value) => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const loadNext = async () => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor: nextCursor.value, limit: 100 })
    rows.value.push(...(page.rows || []))
    nextCursor.value = page.nextCursor || null
  } finally {
    loading.value = false
  }
}
onMounted(loadNext)
</script>
<style scoped>
* { box-sizing: border-box; }
body { margin: 0; }
.analysis-result { min-height: 100vh; color: #202124; background: #fff; font: 14px/1.5 Arial, sans-serif; }
.result-header { display: flex; gap: 32px; padding: 16px 20px; border-bottom: 1px solid #dfe3e8; background: #f7f8fa; }
.result-header div { display: grid; gap: 2px; }
.result-header span { color: #606770; font-size: 12px; }
.result-header strong { font-size: 20px; font-weight: 650; }
.table-wrap { width: 100%; overflow: auto; }
table { width: 100%; min-width: 1080px; border-collapse: collapse; }
th, td { padding: 10px 12px; border-bottom: 1px solid #ebeef2; text-align: left; white-space: nowrap; }
th { position: sticky; top: 0; z-index: 1; color: #4f5660; background: #f4f6f8; font-size: 12px; font-weight: 600; }
.number { text-align: right; font-variant-numeric: tabular-nums; }
.empty { height: 120px; color: #8a9099; text-align: center; }
footer { display: flex; justify-content: center; padding: 14px; }
button { min-width: 96px; padding: 7px 14px; border: 1px solid #b8c0ca; border-radius: 4px; color: #303640; background: #fff; cursor: pointer; }
button:disabled { cursor: default; opacity: .55; }
</style>
`,
    },
    tests: [
        {
            id: 'empty_data',
            kind: 'empty',
            selection: { subjects: [{ id: 'p0', type: 'person' }], bankCards: [] },
            params: { amountThreshold: 10000, mode: 'all' },
            fixtures: { bank: [] },
            expect: { success: true, datasets: ['matches'] },
        },
        {
            id: 'normal_match',
            kind: 'match',
            selection: { subjects: [{ id: 'p1', type: 'person' }], bankCards: ['CARD-1'] },
            params: { amountThreshold: 10000, mode: 'all' },
            fixtures: {
                bank: [{ id: 1, transaction_time: '2026-01-01', amount: 80000 }],
            },
            expect: { success: true, datasets: ['matches'] },
        },
    ],
};
