<template>
  <main class="legacy-report-layout fund-report-page">
    <header class="fund-report-titlebar">
      <strong>资金分析报告</strong>
    </header>

    <section v-if="currentSubject" class="fund-report-toolbar">
      <h1>关于{{ currentSubject?.name }}的资金分析报告</h1>
      <div class="report-actions">
        <div class="date-range" aria-label="报告日期范围">
          <input :value="reportStartDate" type="text" placeholder="开始日期" readonly>
          <span>至</span>
          <input :value="reportEndDate" type="text" placeholder="结束日期" readonly>
        </div>
        <button class="primary-button" type="button" :disabled="!datasetId" @click="exportDataset">导出</button>
      </div>
    </section>

    <article v-if="currentSubject" class="report-reader">
      <section class="fund-report-sections report-sections">
        <details class="report-collapse section-bank-overview" open>
          <summary>
            <span class="section-dot" />
            <strong>银行流水情况</strong>
            <span class="toggle-text" />
          </summary>
          <div class="section-body">
            <h2>1.{{ currentSubject.name }}银行流水总体情况：</h2>
            <p class="report-paragraph">{{ bankOverviewText }}</p>
            <h3>银行卡流水总体情况统计表</h3>
            <div class="table-shell">
              <table class="bank-card-table">
                <thead><tr><th class="index-column">序号</th><th>银行卡尾号</th><th>交易次数</th><th>银行卡用途</th></tr></thead>
                <tbody>
                  <tr v-for="(row, index) in bankCardRows" :key="row.card_number || index">
                    <td>{{ index + 1 }}</td>
                    <td>{{ bankCardLabel(row) }}</td>
                    <td><button class="link" type="button" @click="openTransactionRows(row)">{{ integer(row.transaction_count) }}</button></td>
                    <td class="purpose-cell">{{ row.purpose || '未识别明确用途' }}</td>
                  </tr>
                  <tr v-if="!bankCardRows.length"><td colspan="4" class="table-empty">暂无银行卡流水</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </details>

        <details class="report-collapse section-cash-deposit">
          <summary>
            <span class="section-dot" />
            <strong>现金存款情况</strong>
            <span class="toggle-text" />
          </summary>
          <div class="section-body">
            <h2>1.{{ currentSubject.name }}现金存款情况：</h2>
            <div v-if="cashDepositRows.some(row => number(row.transaction_count) > 0)" class="narrative-list">
              <p v-for="row in cashDepositRows.filter(item => number(item.transaction_count) > 0)" :key="row.card_number || row.index">
                {{ month(row.first_time) }}至{{ month(row.last_time) }}，在{{ row.bank_name || '未识别银行' }}（{{ row.card_tail || tail(row.card_number) }}）共存入
                <button class="link inline-link" type="button" @click="openTransactionRows(row)">{{ integer(row.transaction_count) }}</button>
                笔合计{{ wan(row.income_amount) }}万元。
              </p>
            </div>
            <p v-else class="report-paragraph muted">当前筛选范围内未识别到现金存入记录。</p>
          </div>
        </details>

        <details class="report-collapse section-counterparty">
          <summary>
            <span class="section-dot" />
            <strong>资金往来情况</strong>
            <span class="toggle-text" />
          </summary>
          <div class="section-body counterparty-body">
            <h3>资金流入统计表</h3>
            <div class="counterparty-filter">
              <label for="minimum-transfer">最小转入金额：</label>
              <input id="minimum-transfer" v-model.number="draftMinTransferWan" min="0" step="1" type="number" placeholder="请输入金额（万元）" @keyup.enter="applyCounterpartyFilter">
              <button class="primary-button" type="button" @click="applyCounterpartyFilter">搜索</button>
            </div>
            <div class="table-shell">
              <table class="counterparty-table">
                <thead><tr><th class="index-column">序号</th><th>对方户名</th><th>总交易金额(万元)</th><th>转入金额(万元)</th><th>转出金额(万元)</th><th>净转入金额(万元)</th><th>首次交易时间</th><th>末次交易时间</th></tr></thead>
                <tbody>
                  <tr v-for="(row, index) in counterpartyPageRows" :key="`${row.counterparty_name}:${index}`">
                    <td>{{ (counterpartyPage - 1) * counterpartyPageSize + index + 1 }}</td>
                    <td>{{ row.counterparty_name || '未知对手方' }}</td>
                    <td>{{ wan(row.total_amount) }}</td>
                    <td><button class="link" type="button" @click="openTransactionRows(row)">{{ wan(row.income_amount) }}</button></td>
                    <td>{{ wan(row.expense_amount) }}</td>
                    <td>{{ signedWan(row.net_amount) }}</td>
                    <td>{{ month(row.first_time) }}</td>
                    <td>{{ month(row.last_time) }}</td>
                  </tr>
                  <tr v-if="!counterpartyPageRows.length"><td colspan="8" class="table-empty">暂无符合条件的资金往来记录</td></tr>
                </tbody>
              </table>
            </div>
            <nav v-if="counterpartyPageCount > 1" class="client-pagination" aria-label="资金往来分页">
              <button type="button" :disabled="counterpartyPage <= 1" title="上一页" @click="counterpartyPage -= 1">‹</button>
              <button v-for="page in counterpartyPageCount" :key="page" type="button" :class="{ active: page === counterpartyPage }" @click="counterpartyPage = page">{{ page }}</button>
              <button type="button" :disabled="counterpartyPage >= counterpartyPageCount" title="下一页" @click="counterpartyPage += 1">›</button>
            </nav>
          </div>
        </details>

        <details class="report-collapse section-primary-card">
          <summary>
            <span class="section-dot" />
            <strong>主要银行卡分析</strong>
            <span class="toggle-text" />
          </summary>
          <div class="section-body">
            <template v-if="primaryCardSummary">
              <h2>1.{{ currentSubject.name }}主要银行卡分析：</h2>
              <p class="report-paragraph">
                {{ primaryCardSummary.bank_name || '未识别银行' }}：{{ primaryCardSummary.card_tail || tail(primaryCardSummary.card_number) }}。该银行卡资金流入{{ wan(primaryCardSummary.income_amount) }}万元，资金流出{{ wan(primaryCardSummary.expense_amount) }}万元。<br>
                现金存款 <span class="highlight">{{ wan(primaryCardSummary.cash_deposit_amount) }}</span> 万元，接受他人转账 <span class="highlight">{{ wan(primaryCardSummary.incoming_transfer_amount) }}</span> 万元，转账他人 <span class="highlight">{{ wan(primaryCardSummary.outgoing_transfer_amount) }}</span> 万元。
              </p>
              <h3>接受他人转账统计表</h3>
              <div class="table-shell">
                <table class="primary-card-table">
                  <thead><tr><th class="index-column">序号</th><th>名称</th><th>交易次数</th><th>金额(万元)</th><th>首次交易时间</th><th>末次交易时间</th><th>备注</th></tr></thead>
                  <tbody>
                    <tr v-for="(row, index) in primaryIncomingRows" :key="`${row.counterparty_name}:${index}`">
                      <td>{{ index + 1 }}</td>
                      <td>{{ row.counterparty_name || '未知对手方' }}</td>
                      <td><button class="link" type="button" @click="openTransactionRows(row)">{{ integer(row.transaction_count) }}</button></td>
                      <td>{{ wan(row.total_amount) }}</td>
                      <td>{{ month(row.first_time) }}</td>
                      <td>{{ month(row.last_time) }}</td>
                      <td>{{ row.note || '' }}</td>
                    </tr>
                    <tr v-if="!primaryIncomingRows.length"><td colspan="7" class="table-empty">未识别到该卡接受他人转账记录</td></tr>
                  </tbody>
                </table>
              </div>
              <p class="table-total">合计：{{ wan(primaryIncomingTotal) }}万元</p>
            </template>
            <p v-else class="report-paragraph muted">当前对象没有可分析的主要银行卡。</p>
          </div>
        </details>
      </section>
    </article>

    <div v-if="loading && !rows.length" class="empty">正在生成报告页面...</div>
    <div v-else-if="!loading && !rows.length" class="empty">暂无可生成报告的分析数据</div>
    <footer v-if="nextCursor" class="load-more"><button type="button" :disabled="loading" @click="loadRows">{{ loading ? '加载中...' : '加载更多报告内容' }}</button></footer>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const draftMinTransferWan = ref(0)
const appliedMinTransferWan = ref(0)
const counterpartyPage = ref(1)
const counterpartyPageSize = 10
const datasetId = props.result.datasets?.find(item => item.name === 'results')?.datasetId || props.result.datasets?.[0]?.datasetId
const number = value => Number(value || 0)
const integer = value => number(value).toLocaleString('zh-CN')
const wan = value => (number(value) / 10000).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const signedWan = value => (number(value) / 10000).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const tail = value => {
  const card = String(value || '')
  return card.length > 4 ? card.slice(-4) : card || '-'
}
const month = value => {
  const match = String(value || '').match(/(\d{4})[-/.年](\d{1,2})/)
  return match ? `${match[1]}年${String(match[2]).padStart(2, '0')}月` : (String(value || '') || '未知时间')
}

const summarySubjects = Array.isArray(props.result.summary?.subjects) ? props.result.summary.subjects : []
const currentSubject = computed(() => {
  const subject = summarySubjects[0]
  const row = rows.value[0]
  if (!subject && !row) return null
  return {
    key: String(subject?.key || row?.subject_key || ''),
    name: String(subject?.name || row?.subject_name || '未命名对象'),
  }
})
const reportRows = computed(() => rows.value)
const subjectSummary = computed(() => reportRows.value.find(row => row.row_type === 'subject_summary'))
const bankCardRows = computed(() => reportRows.value.filter(row => row.row_type === 'bank_card_summary'))
const cashDepositRows = computed(() => reportRows.value.filter(row => row.row_type === 'cash_deposit_summary'))
const counterpartyRows = computed(() => reportRows.value.filter(row => row.row_type === 'counterparty_summary' && number(row.transaction_count) > 0))
const filteredCounterpartyRows = computed(() => counterpartyRows.value.filter(row => number(row.income_amount) >= appliedMinTransferWan.value * 10000))
const counterpartyPageCount = computed(() => Math.max(1, Math.ceil(filteredCounterpartyRows.value.length / counterpartyPageSize)))
const counterpartyPageRows = computed(() => {
  const start = (counterpartyPage.value - 1) * counterpartyPageSize
  return filteredCounterpartyRows.value.slice(start, start + counterpartyPageSize)
})
const primaryCardSummary = computed(() => reportRows.value.find(row => row.row_type === 'primary_card_summary'))
const primaryIncomingRows = computed(() => reportRows.value.filter(row => row.row_type === 'primary_card_incoming'))
const primaryIncomingTotal = computed(() => primaryIncomingRows.value.reduce((sum, row) => sum + number(row.total_amount), 0))
const reportStartDate = computed(() => props.result.summary?.startDate || String(subjectSummary.value?.first_time || '').slice(0, 10))
const reportEndDate = computed(() => props.result.summary?.endDate || String(subjectSummary.value?.last_time || '').slice(0, 10))
const bankOverviewText = computed(() => {
  const row = subjectSummary.value
  if (!row) return `${currentSubject.value?.name || '当前对象'}在当前筛选范围内没有银行流水。`
  const banks = String(row.bank_name || '').split('、').filter(Boolean)
  const bankText = banks.length ? banks.join('、') : '未识别银行'
  const bankCount = integer(row.bank_count)
  const cardCount = integer(row.card_count)
  return `${currentSubject.value.name}共在${bankText}${banks.length > 1 ? '等' : ''}${bankCount}家银行开户，共${cardCount}张银行卡，${month(row.first_time)}至${month(row.last_time)}，人民币资金总流入约${wan(row.income_amount)}万元，资金总流出约${wan(row.expense_amount)}万元，资金净流入约${wan(row.net_amount)}万元。其主要银行卡的大致用途如下表所示。`
})

const bankCardLabel = row => `${row.bank_name && row.bank_name !== '未识别银行' ? `${row.bank_name}：` : ''}${row.card_tail || tail(row.card_number)}`
const applyCounterpartyFilter = () => {
  appliedMinTransferWan.value = Math.max(0, number(draftMinTransferWan.value))
  counterpartyPage.value = 1
}
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') { try { values = JSON.parse(values) } catch { values = values.split(',') } }
  if (!Array.isArray(values)) values = []
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openTransactionRows = async row => {
  const ids = rowIds(row)
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const exportDataset = () => datasetId && props.resultSdk.exportDataset({ datasetId, fileName: `${currentSubject.value?.name || ''}资金分析报告` })
const loadRows = async () => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor: nextCursor.value, limit: 500 })
    rows.value.push(...(page.rows || []))
    nextCursor.value = page.nextCursor || null
  } finally {
    loading.value = false
  }
}
onMounted(loadRows)
</script>

<style scoped>
* { box-sizing: border-box; }
.legacy-report-layout { min-height: 100vh; color: #252a34; background: #f6f7fa; font: 14px/1.7 Arial, 'Microsoft YaHei', sans-serif; }
.fund-report-titlebar { height: 48px; display: flex; align-items: center; padding: 0 24px; border-bottom: 1px solid #cbd7ed; background: #dbe6f8; font-size: 17px; }
.fund-report-toolbar { min-height: 86px; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 20px; padding: 16px 28px; background: #fff; border-bottom: 1px solid #e4e8ef; }
.fund-report-toolbar h1 { grid-column: 2; margin: 0; text-align: center; font-size: 22px; letter-spacing: 0; }
.report-actions, .date-range { display: flex; align-items: center; gap: 10px; }
.report-actions { grid-column: 3; justify-content: flex-end; }
.date-range { padding: 7px 10px; border: 1px solid #d8dee8; border-radius: 4px; }
.date-range input { width: 110px; border: 0; outline: 0; background: transparent; color: #657184; text-align: center; }
.primary-button { min-width: 64px; padding: 8px 15px; border: 0; border-radius: 4px; background: #268df2; color: #fff; cursor: pointer; }
.primary-button:disabled { background: #b9c7d8; cursor: not-allowed; }
.report-reader { padding: 26px 36px 48px; }
.report-sections { display: grid; gap: 22px; }
.report-collapse { overflow: hidden; border: 1px solid #edf0f4; border-radius: 6px; background: #fff; box-shadow: 0 4px 14px rgba(36, 49, 71, .05); }
.report-collapse summary { min-height: 54px; display: grid; grid-template-columns: 22px 1fr auto; align-items: center; gap: 10px; margin: 20px 28px; padding: 0 20px; background: #edf4ff; cursor: pointer; list-style: none; }
.report-collapse summary::-webkit-details-marker { display: none; }
.report-collapse summary strong { font-size: 17px; font-weight: 500; }
.section-dot { width: 16px; height: 16px; border-radius: 50%; background: linear-gradient(90deg, #6fa5ff 0 50%, #305ef3 50%); box-shadow: 5px 0 9px rgba(48, 94, 243, .24); }
.toggle-text::before { content: '展开'; color: #287be0; }
.report-collapse[open] .toggle-text::before { content: '收起'; }
.section-body { padding: 0 40px 30px; border-top: 1px solid transparent; }
.section-body h2 { margin: 0 0 10px; font-size: 16px; }
.section-body h3 { margin: 24px 0 12px; color: #287be0; text-align: center; font-size: 16px; font-weight: 500; }
.report-paragraph, .narrative-list p { margin: 8px 12px; font-size: 15px; }
.narrative-list { display: grid; gap: 4px; }
.muted, .table-empty { color: #8b95a5; }
.highlight { color: #287be0; }
.table-shell { width: 100%; overflow: auto; }
table { width: 100%; min-width: 760px; border-collapse: collapse; table-layout: fixed; }
th, td { padding: 10px 12px; border: 1px solid #dce3ec; text-align: center; vertical-align: middle; }
th { background: #f6f8fb; color: #566176; font-weight: 600; }
.index-column { width: 54px; }
.bank-card-table th:nth-child(2) { width: 220px; }
.bank-card-table th:nth-child(3) { width: 160px; }
.purpose-cell { line-height: 1.45; white-space: normal; }
.counterparty-table { min-width: 1180px; }
.counterparty-table th:nth-child(2) { width: 240px; }
.primary-card-table { min-width: 980px; }
.link { padding: 0; border: 0; background: transparent; color: #2478ed; cursor: pointer; }
.inline-link { margin: 0 2px; }
.counterparty-filter { display: flex; align-items: center; gap: 12px; margin: 0 0 18px; }
.counterparty-filter input { width: 220px; padding: 8px 10px; border: 1px solid #d5dce7; border-radius: 4px; }
.client-pagination { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.client-pagination button { min-width: 34px; height: 34px; border: 0; border-radius: 3px; background: #f1f3f6; color: #596273; cursor: pointer; }
.client-pagination button.active { background: #268df2; color: #fff; }
.client-pagination button:disabled { color: #bbc3ce; cursor: not-allowed; }
.table-total { margin: 14px 0 0; font-size: 16px; font-weight: 600; }
.empty, .load-more { padding: 70px 20px; background: #fff; color: #8b95a5; text-align: center; }
.load-more button { padding: 8px 18px; border: 1px solid #cad5e4; border-radius: 4px; background: #fff; color: #287be0; cursor: pointer; }
@media (max-width: 980px) {
  .fund-report-toolbar { grid-template-columns: 1fr; }
  .fund-report-toolbar h1, .report-actions { grid-column: 1; }
  .fund-report-toolbar h1 { order: -1; }
  .report-actions { justify-content: flex-start; flex-wrap: wrap; }
  .report-reader { padding: 18px 12px 36px; }
  .report-collapse summary { margin: 12px; }
  .section-body { padding: 0 16px 22px; }
}
@media (max-width: 620px) {
  .date-range { width: 100%; justify-content: space-between; }
  .date-range input { min-width: 0; flex: 1; }
  .counterparty-filter { align-items: stretch; flex-direction: column; }
  .counterparty-filter input { width: 100%; }
}
</style>
