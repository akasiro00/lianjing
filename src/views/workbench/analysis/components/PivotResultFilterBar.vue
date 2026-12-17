<template>
  <div v-if="config.filterFields.length > 0" class="pivot-filters-bar">
    <div v-for="filterField in config.filterFields" :key="filterField.field" class="filter-item">
      <label class="filter-label">{{ getFieldLabel(filterField.field) }}:</label>
      <el-popover
        v-model:visible="filterPopoverVisible[filterField.field]"
        placement="bottom-start"
        :width="260"
        trigger="click"
        popper-class="pivot-filter-popover"
      >
        <template #reference>
          <div class="filter-trigger">
            <span class="filter-value">{{ getPivotFilterDisplayValue(filterField) }}</span>
            <el-icon><ArrowDown /></el-icon>
          </div>
        </template>

        <PivotFilterSelector
          :case-id="config.caseId"
          :data-type="config.dataType"
          :field="filterField.field"
          :initial-values="filterField.values"
          @confirm="(values) => handleFilterConfirm(filterField.field, values)"
          @cancel="filterPopoverVisible[filterField.field] = false"
        />
      </el-popover>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import type { FieldInfo, PivotConfig } from '@/types/pivot'
import { getPivotFilterDisplayValue } from '../utils/pivotResultTable'
import { resolvePivotFieldLabel } from '../utils/pivotFieldLabels'
import PivotFilterSelector from './PivotFilterSelector.vue'

const props = defineProps<{
  config: PivotConfig
  availableFields: FieldInfo[]
}>()

const emit = defineEmits<{
  'filter-change': [field: string, values: any[]]
}>()

const filterPopoverVisible = ref<Record<string, boolean>>({})

const getFieldLabel = (field: string) => resolvePivotFieldLabel(
  props.config.dataType,
  field,
  props.availableFields
)

const handleFilterConfirm = (field: string, values: any[]) => {
  emit('filter-change', field, values)
  filterPopoverVisible.value[field] = false
}
</script>
