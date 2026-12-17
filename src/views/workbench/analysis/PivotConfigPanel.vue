<template>
  <div class="pivot-config-panel">
    <PivotFieldSelector
      v-model:search-query="searchQuery"
      :fields="filteredFields"
      :used-fields="usedFields"
      @toggle-field="onToggleField"
      @drag-field="onDragStart"
    />

    <PivotAreaGrid
      :config="config"
      :get-field-label="getFieldLabel"
      :get-agg-label="getAggLabel"
      @drag-field="onDragStart"
      @drop-area="onDrop"
      @remove-field="removeField"
      @update-value="updateValueField"
    />
  </div>
</template>

<script setup lang="ts">
import type { FieldInfo, FieldRole, PivotConfig, PivotValueField } from '@/types/pivot'
import PivotAreaGrid from './components/PivotAreaGrid.vue'
import PivotFieldSelector from './components/PivotFieldSelector.vue'
import { usePivotConfigPanel } from './composables/usePivotConfigPanel'

const props = defineProps<{
  config: PivotConfig
  availableFields: FieldInfo[]
}>()

const emit = defineEmits<{
  'add-field': [field: string, area: FieldRole]
  'remove-field': [field: string, area: FieldRole, index?: number]
  'update-value': [field: string, updates: Partial<PivotValueField>, index?: number]
}>()

const {
  searchQuery,
  filteredFields,
  usedFields,
  onToggleField,
  onDragStart,
  onDrop,
  removeField,
  updateValueField,
  getFieldLabel,
  getAggLabel
} = usePivotConfigPanel(props, emit)
</script>
