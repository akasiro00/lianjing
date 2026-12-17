<template>
  <div class="pivot-mode-strip" role="tablist" aria-label="分析方式">
    <div
      v-for="mode in modes"
      :key="mode.key"
      class="mode-entry"
    >
      <el-dropdown
        v-if="mode.children?.length"
        trigger="click"
        teleported
        popper-class="pivot-mode-dropdown-popper"
        @command="$emit('command', $event)"
      >
        <button
          type="button"
          class="mode-btn mode-btn-dropdown"
          :class="{ active: activeMode === mode.key }"
          @click="$emit('select', mode.key)"
        >
          <el-icon><component :is="mode.icon" /></el-icon>
          <span>{{ mode.label }}</span>
          <small v-if="getActiveOptionLabel(mode)" class="mode-sub-label">{{ getActiveOptionLabel(mode) }}</small>
          <el-icon class="mode-caret"><ArrowDown /></el-icon>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="child in mode.children"
              :key="child.key"
              :command="{ modeKey: mode.key, field: child.field }"
              :class="{ active: activeMode === mode.key && activeField === child.field }"
            >
              {{ child.label }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <button
        v-else
        type="button"
        class="mode-btn"
        :class="{ active: activeMode === mode.key }"
        @click="$emit('select', mode.key)"
      >
        <el-icon><component :is="mode.icon" /></el-icon>
        <span>{{ mode.label }}</span>
      </button>
    </div>
    <div v-if="$slots.meta" class="mode-strip-meta">
      <slot name="meta" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown } from '@element-plus/icons-vue'

type PivotModeChild = { key: string; label: string; field: string }
type PivotMode = {
  key: string
  label: string
  icon: any
  fields: string[]
  defaultField?: string
  children?: PivotModeChild[]
}

defineProps<{
  modes: PivotMode[]
  activeMode: string
  activeField: string
  getActiveOptionLabel: (mode: PivotMode) => string
}>()

defineEmits<{
  select: [modeKey: string]
  command: [command: { modeKey?: string; field?: string }]
}>()
</script>
