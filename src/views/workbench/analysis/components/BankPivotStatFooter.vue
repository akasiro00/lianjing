<template>
  <footer class="pivot-stat-footer">
    <div
      v-for="item in items"
      :key="item.label"
      class="stat-item"
      :class="item.className"
    >
      <span>{{ item.label }}</span>
      <strong>{{ item.value }}</strong>
    </div>
  </footer>
</template>

<script setup lang="ts">
import type { BankDetailStatItem } from '../utils/bankPivotUtils'

defineProps<{
  items: BankDetailStatItem[]
}>()
</script>
