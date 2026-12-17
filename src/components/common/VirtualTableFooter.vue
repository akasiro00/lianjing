<template>
  <div class="table-footer">
    <el-pagination
      v-model:current-page="currentPageModel"
      v-model:page-size="pageSizeModel"
      :page-sizes="pageSizes"
      :total="total"
      layout="total, sizes, prev, pager, next, jumper"
      @size-change="$emit('size-change', $event)"
      @current-change="$emit('current-change', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ElPagination } from 'element-plus'

const props = defineProps<{
  currentPage: number
  pageSize: number
  pageSizes: number[]
  total: number
}>()

const emit = defineEmits<{
  'update:currentPage': [value: number]
  'update:pageSize': [value: number]
  'size-change': [value: number]
  'current-change': [value: number]
}>()

const currentPageModel = computed({
  get: () => props.currentPage,
  set: value => emit('update:currentPage', value),
})

const pageSizeModel = computed({
  get: () => props.pageSize,
  set: value => emit('update:pageSize', value),
})
</script>

