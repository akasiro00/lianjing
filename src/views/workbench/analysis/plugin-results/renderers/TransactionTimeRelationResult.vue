<template>
  <div class="time-relation-result" v-loading="loading">
    <div class="relation-pairs">
      <div
        v-for="row in topRows"
        :key="row.index"
        class="relation-pair"
      >
        <div class="relation-node bank">
          <strong>{{ row.transactionTime || '-' }}</strong>
          <span>{{ row.accountName || row.cardNumber || '未知账户' }}</span>
          <small>{{ formatAmount(row.amount) }} / {{ row.opponent || '未知对手' }}</small>
        </div>
        <div class="relation-gap">
          {{ row.timeDiffMinutes ?? '-' }} 分钟
        </div>
        <div class="relation-node comm">
          <strong>{{ row.eventTime || '-' }}</strong>
          <span>{{ row.relationType || '通联' }}：{{ row.phone || '-' }}</span>
          <small>{{ row.otherName || row.otherNumber || row.eventSummary || '-' }}</small>
        </div>
        <el-button
          v-if="Array.isArray(row.rowIds) && row.rowIds.length"
          link
          type="primary"
          @click.stop="$emit('open-detail', row)"
        >
          明细
        </el-button>
      </div>
    </div>
    <GenericTableResult
      class="relation-table"
      :plugin="plugin"
      :rows="rows"
      :columns="columns"
      :loading="false"
      :meta="meta"
      @open-detail="$emit('open-detail', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import GenericTableResult from './GenericTableResult.vue'
import type { GenericResultColumn } from '../composables/useGenericTableResult'
import { formatAmount } from '../utils/pluginResultPresentation'

type ResultRow = Record<string, any>

const props = withDefaults(defineProps<{
  plugin?: Record<string, any> | null
  rows?: ResultRow[]
  columns?: GenericResultColumn[]
  loading?: boolean
  meta?: Record<string, any>
}>(), {
  plugin: null,
  rows: () => [],
  columns: () => [],
  loading: false,
  meta: () => ({}),
})

defineEmits<{
  'open-detail': [row: ResultRow]
}>()

const topRows = computed(() => props.rows.slice(0, 8))
</script>
