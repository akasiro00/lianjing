<template>
  <div v-if="dimensions.length" class="dimension-filter-container">
    <el-collapse v-model="activeDimensionModel" accordion @change="$emit('dimension-change', $event)">
      <el-collapse-item v-for="dimension in dimensions" :key="dimension.field" :name="dimension.field">
        <template #title>
          <div class="dimension-header-wrapper">
            <span class="dimension-title">
              {{ dimension.label }}
              <span v-if="activeDimension === dimension.field && selectedValues.length > 0" class="selected-count">
                (已选 {{ selectedValues.length }} 项)
              </span>
            </span>
            <el-button
              v-if="activeDimension === dimension.field && selectedValues.length > 0"
              type="primary"
              link
              size="small"
              class="clear-btn"
              @click.stop="$emit('clear')"
            >
              清空
            </el-button>
          </div>
        </template>

        <div class="dimension-content">
          <el-input
            v-model="searchModel"
            size="small"
            placeholder="输入关键字搜索..."
            clearable
            class="mb-2"
          />
          <div class="filter-options-scroll">
            <el-empty v-if="filteredOptions.length === 0" description="暂无数据" :image-size="40" />
            <el-checkbox-group v-else v-model="selectedValuesModel" class="filter-checkbox-group">
              <el-checkbox
                v-for="option in filteredOptions.slice(0, 50)"
                :key="option"
                :label="option"
                :value="option"
                class="filter-option-item"
              >
                <span :title="option" class="truncate-text">{{ option }}</span>
              </el-checkbox>
            </el-checkbox-group>
            <div v-if="filteredOptions.length > 50" class="more-hint">
              仅显示前50条数据，请使用搜索。
            </div>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DataWarehouseFilterDimension } from '../config'

const props = defineProps<{
  dimensions: DataWarehouseFilterDimension[]
  activeDimension: string
  search: string
  options: string[]
  selectedValues: string[]
}>()

const emit = defineEmits<{
  'update:activeDimension': [value: string]
  'update:search': [value: string]
  'update:selectedValues': [value: string[]]
  'dimension-change': [value: string | string[]]
  clear: []
}>()

const activeDimensionModel = computed({
  get: () => props.activeDimension,
  set: value => emit('update:activeDimension', String(value || '')),
})

const searchModel = computed({
  get: () => props.search,
  set: value => emit('update:search', value),
})

const selectedValuesModel = computed({
  get: () => props.selectedValues,
  set: value => emit('update:selectedValues', value),
})

const filteredOptions = computed(() => {
  if (!props.search) return props.options
  const keyword = props.search.toLowerCase()
  return props.options.filter(option => option && option.toLowerCase().includes(keyword))
})
</script>
