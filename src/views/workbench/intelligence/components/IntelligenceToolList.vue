<template>
  <div class="intelligence-tools-section">
    <button
      v-for="tool in tools"
      :key="tool.event"
      type="button"
      class="intelligence-tool-card"
      @click="openTool(tool.event)"
    >
      <span class="intelligence-tool-icon">{{ tool.icon }}</span>
      <span class="intelligence-tool-info">
        <span class="intelligence-tool-name">{{ tool.name }}</span>
        <span class="intelligence-tool-desc">{{ tool.description }}</span>
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
type ToolEvent = 'open-pivot-table' | 'open-money-flow' | 'open-trace-analysis'

const emit = defineEmits<{
  (event: ToolEvent): void
}>()

const tools: Array<{
  event: ToolEvent
  icon: string
  name: string
  description: string
}> = [
  {
    event: 'open-pivot-table',
    icon: '📊',
    name: '数据透视表',
    description: '多维度数据交叉聚合分析'
  },
  {
    event: 'open-money-flow',
    icon: '💸',
    name: '资金穿透分析',
    description: '多层级资金流向追踪与闭环检测'
  },
  {
    event: 'open-trace-analysis',
    icon: '📍',
    name: '活动轨迹分析',
    description: '基于地理位置的活动轨迹追踪'
  }
]

const openTool = (event: ToolEvent) => {
  emit(event)
}
</script>
