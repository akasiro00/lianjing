<template>
  <el-menu
    mode="horizontal"
    :ellipsis="false"
    class="workbench-nav-menu"
  >
    <el-sub-menu
      v-for="group in groups"
      :key="group.index"
      :index="group.index"
    >
      <template #title>
        <el-icon><component :is="group.icon" /></el-icon>{{ group.label }}
      </template>

      <el-menu-item
        v-for="item in group.items"
        :key="item.index"
        :index="item.index"
        @click="$emit('select', item)"
      >
        <el-icon><component :is="item.icon" /></el-icon>{{ item.label }}
      </el-menu-item>
    </el-sub-menu>
  </el-menu>
</template>

<script setup lang="ts">
import type { WorkbenchNavGroup, WorkbenchNavItem } from './workbenchHeaderNav'

defineProps<{
  groups: WorkbenchNavGroup[]
}>()

defineEmits<{
  (e: 'select', item: WorkbenchNavItem): void
}>()
</script>
