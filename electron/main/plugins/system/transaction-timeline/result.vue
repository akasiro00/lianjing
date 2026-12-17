<template>
  <main class="legacy-timeline-layout screenshot-timeline-layout">
    <nav class="year-strip screenshot-year-track">
      <button
        v-for="year in years"
        :key="year"
        type="button"
        :class="{ active: activeYear === year }"
        @click="selectYear(year)"
      >
        <span>{{ year }}年</span>
        <i></i>
      </button>
    </nav>

    <section class="timeline-body">
      <aside class="month-nav month-sidebar">
        <button type="button" :class="{ active: !activeMonth }" @click="activeMonth = ''">全部</button>
        <button
          v-for="month in months"
          :key="month.value"
          type="button"
          :class="{ active: activeMonth === month.value }"
          @click="activeMonth = month.value"
        >
          {{ month.label }}
        </button>
      </aside>

      <section class="event-stream">
        <template v-if="days.length">
          <article v-for="day in days" :key="day.date" class="timeline-day">
            <div class="day-marker"></div>
            <div class="day-content">
              <h2>{{ day.date }}</h2>
              <ol>
                <li v-for="(row, index) in day.rows" :key="row.row_id || index" class="timeline-event">
                  <span class="event-dot"></span>
                  <time>{{ timeOnly(row.transaction_time) }}</time>
                  <span class="money-icon">¥</span>
                  <span class="event-type">{{ row.flag || '账户交易' }}</span>
                  <p>
                    <span>本方：</span><a href="#" @click.prevent="openTransactionRows(row)">{{ row.account_name || row.card_number || '未知账户' }}</a>
                    <span>金额：</span><a href="#" @click.prevent="openTransactionRows(row)">{{ money(row.amount) }}元</a>
                    <span>对方：</span><em>{{ row.opponent || '' }}</em>
                    <span>交易情况：</span><em>{{ row.summary || '-' }}</em>
                  </p>
                </li>
              </ol>
            </div>
          </article>
        </template>

        <div v-else-if="!loading" class="empty">当前筛选条件下暂无交易事件</div>
        <div class="end-tip">{{ nextCursor ? '继续加载可查看更多数据...' : '没有更多数据了...' }}</div>
        <button v-if="nextCursor" type="button" class="load-more-button" :disabled="loading" @click="loadNext">
          {{ loading ? '加载中...' : '加载更多' }}
        </button>
      </section>
    </section>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'

const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })

const rows = ref([])
const loading = ref(false)
const nextCursor = ref(null)
const activeYear = ref('')
const activeMonth = ref('')

const datasetId = props.result.datasets.find(item => item.name === 'results')?.datasetId || props.result.datasets[0]?.datasetId
const money = value => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const dateKey = value => String(value || '').slice(0, 10)
const monthKey = value => String(value || '').slice(0, 7)
const timeOnly = value => String(value || '').slice(11, 19) || '-'

const years = computed(() => Array.from(new Set(rows.value.map(row => String(row.transaction_time || '').slice(0, 4)).filter(Boolean))).sort())
const yearRows = computed(() => activeYear.value ? rows.value.filter(row => String(row.transaction_time || '').startsWith(activeYear.value)) : rows.value)
const months = computed(() => {
  const map = new Map()
  yearRows.value.forEach(row => {
    const value = monthKey(row.transaction_time)
    if (value) map.set(value, (map.get(value) || 0) + 1)
  })
  return Array.from(map, ([value]) => ({ value, label: `${Number(value.slice(0, 4))}年${Number(value.slice(5, 7)).toString().padStart(2, '0')}月` }))
    .sort((left, right) => left.value.localeCompare(right.value))
})
const visibleRows = computed(() => activeMonth.value ? yearRows.value.filter(row => monthKey(row.transaction_time) === activeMonth.value) : yearRows.value)
const days = computed(() => {
  const map = new Map()
  visibleRows.value.forEach(row => {
    const date = dateKey(row.transaction_time) || '日期未知'
    if (!map.has(date)) map.set(date, { date, rows: [] })
    map.get(date).rows.push(row)
  })
  return Array.from(map.values()).sort((left, right) => left.date.localeCompare(right.date))
})

watch(years, values => {
  if (!values.includes(activeYear.value)) activeYear.value = values[0] || ''
}, { immediate: true })
watch(months, values => {
  if (activeMonth.value && !values.some(month => month.value === activeMonth.value)) activeMonth.value = ''
})

const selectYear = year => {
  activeYear.value = year
  activeMonth.value = ''
}
const rowIds = row => {
  let values = row?.row_ids
  if (typeof values === 'string') {
    try { values = JSON.parse(values) } catch { values = values.split(',') }
  }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => value !== null && value !== undefined && String(value).trim()))).slice(0, 200)
}
const openTransactionRows = async row => {
  const ids = rowIds(row)
  if (ids.length) await props.resultSdk.openTransactionRows({ rowIds: ids })
}
const loadNext = async () => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor: nextCursor.value, limit: 50 })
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
.legacy-timeline-layout { min-height: 100vh; padding: 12px 14px 28px; color: #2c3138; background: #fff; font: 13px/1.5 Arial, 'Microsoft YaHei', sans-serif; }
.year-strip { display: flex; align-items: flex-start; flex-wrap: wrap; row-gap: 10px; margin: 0 0 22px; }
.year-strip button { position: relative; min-width: 92px; height: 54px; padding: 0; border: 0; background: transparent; color: #000; cursor: pointer; }
.year-strip button::before { content: ''; position: absolute; left: 0; right: 0; bottom: 9px; height: 16px; background: #5da8f4; clip-path: polygon(0 0, calc(100% - 9px) 0, 100% 50%, calc(100% - 9px) 100%, 0 100%, 6px 50%); }
.year-strip button:first-child::before { background: #ffad5a; }
.year-strip button span { position: absolute; left: 14px; top: 0; font-size: 18px; line-height: 24px; }
.year-strip button i { position: absolute; left: 36px; bottom: 2px; width: 22px; height: 22px; border: 5px solid #cbd0d5; border-radius: 50%; background: #fff; }
.year-strip button.active i { border-color: #ff6935; }
.timeline-body { display: grid; grid-template-columns: 156px minmax(0, 1fr); gap: 42px; align-items: start; }
.month-nav { display: grid; width: 156px; border: 1px solid #d1d1d1; box-shadow: 0 0 6px rgba(0,0,0,.16); background: #fff; }
.month-nav button { position: relative; min-height: 44px; border: 0; border-bottom: 1px solid #bfc4ca; background: #fff; color: #000; font-size: 16px; cursor: pointer; }
.month-nav button:last-child { border-bottom: 0; }
.month-nav button.active { background: #3f94f5; color: #fff; }
.month-nav button.active::after { content: ''; position: absolute; top: 0; right: -16px; width: 16px; height: 100%; background: #197cff; clip-path: polygon(0 0, 100% 50%, 0 100%); }
.event-stream { position: relative; min-width: 0; padding-left: 34px; }
.event-stream::before { content: ''; position: absolute; left: 10px; top: 0; bottom: 48px; width: 2px; background: #bcd7f9; }
.timeline-day { position: relative; display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; margin-bottom: 18px; }
.day-marker { width: 16px; height: 16px; margin-left: -31px; margin-top: 2px; border-radius: 50%; background: #3c92fa; }
.day-content h2 { margin: -5px 0 10px; color: #111; font-size: 22px; line-height: 28px; }
.day-content ol { margin: 0; padding: 0; list-style: none; }
.timeline-event { position: relative; min-height: 74px; padding: 0 0 20px 78px; border-bottom: 1px dashed #e3e3e3; }
.timeline-event { contain: layout paint style; content-visibility: auto; contain-intrinsic-size: 0 74px; }
.timeline-event + .timeline-event { padding-top: 16px; }
.event-dot { position: absolute; left: -25px; top: 8px; width: 10px; height: 10px; border-radius: 50%; background: #3c92fa; }
.timeline-event time { position: absolute; left: 0; top: 0; color: #5f6670; font-size: 14px; }
.timeline-event + .timeline-event time { top: 16px; }
.money-icon { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; margin-right: 8px; border-radius: 50%; background: #f05a38; color: #fff; font-size: 13px; font-weight: 700; }
.event-type { color: #5f6670; font-size: 14px; }
.timeline-event p { display: flex; align-items: center; flex-wrap: wrap; gap: 0 18px; margin: 14px 0 0; color: #535b65; font-size: 14px; }
.timeline-event p span { color: #535b65; }
.timeline-event a { color: #1689f5; text-decoration: none; }
.timeline-event em { min-width: 54px; color: #535b65; font-style: normal; }
.empty { padding: 32px 0; color: #a0a6af; font-size: 14px; text-align: center; }
.end-tip { margin: 4px 0 12px; color: #a3a3a3; font-size: 14px; text-align: center; }
.load-more-button { display: block; min-width: 96px; height: 32px; margin: 0 auto; border: 1px solid #1689f5; border-radius: 4px; background: #fff; color: #1689f5; cursor: pointer; }
.load-more-button:disabled { opacity: .58; cursor: default; }
@media (max-width: 980px) {
  .timeline-body { grid-template-columns: 132px minmax(0, 1fr); gap: 30px; }
  .month-nav { display: grid; width: 132px; overflow: visible; }
  .month-nav button { min-width: 0; font-size: 14px; }
}
@media (max-width: 640px) {
  .legacy-timeline-layout { padding: 10px; }
  .timeline-body { grid-template-columns: 118px minmax(0, 1fr); gap: 22px; }
  .month-nav { width: 118px; }
  .year-strip button { min-width: 84px; }
  .year-strip button span { font-size: 16px; }
  .event-stream { padding-left: 24px; }
  .timeline-event { padding-left: 64px; }
  .timeline-event p { font-size: 13px; }
}
</style>
