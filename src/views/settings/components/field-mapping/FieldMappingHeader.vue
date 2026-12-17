<template>
  <div class="field-mapping-header">
    <h2 class="field-mapping-title">字段映射配置 (Field Mapping)</h2>
    <div class="field-mapping-actions">
      <el-button type="warning" plain @click="$emit('reset')">重置默认</el-button>
      <el-button @click="$emit('refresh')">刷新界面</el-button>
      <el-button type="primary" :loading="saving" @click="$emit('save')">保存配置</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  saving: boolean
}>()

defineEmits<{
  reset: []
  refresh: []
  save: []
}>()
</script>
