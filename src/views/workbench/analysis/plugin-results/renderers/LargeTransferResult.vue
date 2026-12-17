<template>
  <div class="large-transfer-result" v-loading="loading">
    <GenericTableResult
      class="transfer-table"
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
import GenericTableResult from './GenericTableResult.vue'
import type { GenericResultColumn } from '../composables/useGenericTableResult'

type ResultRow = Record<string, any>

withDefaults(defineProps<{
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
</script>
