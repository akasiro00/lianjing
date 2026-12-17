<template>
  <div class="transaction-timeline-result" v-loading="loading">
    <div class="timeline-filter">
      <span>年份</span>
      <el-select
        v-model="selectedYear"
        size="small"
        style="width: 120px"
      >
        <el-option
          v-for="year in years"
          :key="year"
          :label="year"
          :value="year"
        />
      </el-select>
      <span class="timeline-count">当前 {{ filteredRows.length }} 条</span>
    </div>
    <div class="timeline-list">
      <div
        v-for="row in filteredRows"
        :key="row.index"
        class="timeline-item"
      >
        <div class="timeline-dot" />
        <div class="timeline-content">
          <div class="timeline-main">
            <span class="timeline-time">{{ row.transactionTime || '-' }}</span>
            <span class="timeline-title">{{ row.accountName || row.cardNumber || '未知账户' }}</span>
            <span class="timeline-amount">{{ formatAmount(row.amount) }}</span>
            <el-button
              v-if="Array.isArray(row.rowIds) && row.rowIds.length"
              link
              type="primary"
              @click.stop="$emit('open-detail', row)"
            >
              明细
            </el-button>
          </div>
          <div class="timeline-sub">
            <span>{{ row.flag || '-' }}</span>
            <span>{{ row.opponent || '未知对手' }}</span>
            <span>{{ row.summary || '-' }}</span>
          </div>
        </div>
      </div>
      <el-empty v-if="!loading && filteredRows.length === 0" description="暂无分析结果" />
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { formatAmount } from '../utils/pluginResultPresentation'

const props = defineProps({
  plugin: {
    type: Object,
    default: null
  },
  rows: {
    type: Array,
    default: () => []
  },
  columns: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean,
    default: false
  },
  meta: {
    type: Object,
    default: () => ({})
  }
})

defineEmits(['open-detail'])

const selectedYear = ref('')
const years = computed(() => {
  return Array.from(new Set(props.rows
    .map((row) => String(row.transactionTime || '').slice(0, 4))
    .filter(Boolean)))
    .sort((a, b) => Number(b) - Number(a))
})
const filteredRows = computed(() => {
  if (!selectedYear.value) return props.rows
  return props.rows.filter((row) => String(row.transactionTime || '').startsWith(selectedYear.value))
})

watch(
  years,
  (value) => {
    if (!value.includes(selectedYear.value)) {
      selectedYear.value = value[0] || ''
    }
  },
  { immediate: true }
)
</script>
