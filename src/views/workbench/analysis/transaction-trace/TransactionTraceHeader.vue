<template>
  <div class="transaction-trace-header">
    <h2>资金链路追踪</h2>
    <div class="transaction-trace-controls">
      <el-button @click="$emit('reset')">重置</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineEmits<{
  reset: []
}>()
</script>
