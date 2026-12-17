<template>
  <el-dialog
    v-model="visibleModel"
    title="专家级研判意见书"
    width="70%"
    destroy-on-close
  >
    <div class="money-flow-report-container markdown-body">
      <div v-html="html"></div>
    </div>
    <template #footer>
      <el-button @click="visibleModel = false">关闭</el-button>
      <el-button type="primary" @click="$emit('export-pdf')">导出 PDF</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  visible: boolean
  html: string
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'export-pdf': []
}>()

const visibleModel = computed({
  get: () => props.visible,
  set: value => emit('update:visible', value),
})
</script>
