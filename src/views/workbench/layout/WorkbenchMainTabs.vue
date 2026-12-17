<template>
  <el-main class="workbench-main">
    <el-tabs
      v-model="activeTabModel"
      type="card"
      closable
      class="main-tabs"
      @tab-remove="$emit('tab-remove', $event)"
    >
      <el-tab-pane
        v-for="tab in tabs"
        :key="tab.id"
        :label="tab.title"
        :name="tab.id"
        :closable="tab.closable"
      >
        <keep-alive>
          <component
            :is="tab.component"
            v-bind="tab.props"
            :key="tab.id"
            @open-tab="$emit('open-tab', $event)"
          />
        </keep-alive>
      </el-tab-pane>
    </el-tabs>
  </el-main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ElMain, ElTabPane, ElTabs } from 'element-plus'
import type { WorkbenchTab } from './workbenchTabRegistry'

const props = defineProps<{
  activeTab: string
  tabs: WorkbenchTab[]
}>()

const emit = defineEmits<{
  'update:activeTab': [value: string]
  'tab-remove': [name: string | number]
  'open-tab': [payload: any]
}>()

const activeTabModel = computed({
  get: () => props.activeTab,
  set: value => emit('update:activeTab', value),
})
</script>

