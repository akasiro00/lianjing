<template>
  <el-drawer
    v-model="visibleModel"
    title="📊 分析解读"
    size="450px"
    class="summary-drawer"
  >
    <div class="money-flow-summary-content">
      <div class="money-flow-summary-item">
        <span class="label">核心节点:</span>
        <span class="value">{{ targetAccount }}</span>
      </div>
      <div class="money-flow-summary-item">
        <span class="label">分析方向:</span>
        <span class="value">{{ directionLabel }}</span>
      </div>
      <div class="money-flow-summary-item">
        <span class="label">金额筛选:</span>
        <span v-if="filterAmountVal" class="value">{{ filterAmountOp }} {{ filterAmountVal }}</span>
        <span v-else class="value">无</span>
      </div>
      <div class="money-flow-summary-item">
        <span class="label">关联账户数:</span>
        <span class="value">{{ nodeCount }} 个</span>
      </div>

      <div class="money-flow-divider"></div>

      <el-tabs v-model="rankTabModel" class="rank-tabs">
        <el-tab-pane label="按金额 (Top 10)" name="amount">
          <ul class="money-flow-top-list">
            <li
              v-for="(item, index) in topFlowsByAmount"
              :key="`${item.source}-${item.target}-${index}`"
              class="money-flow-clickable-flow"
              @click="$emit('flow-click', item)"
            >
              <span class="rank">{{ index + 1 }}</span>
              <div class="flow-info">
                <div class="flow-nodes">
                  <span class="node-source" :title="item.sourceName">{{ item.sourceName }}</span>
                  <span class="arrow">→</span>
                  <span class="node-target" :title="item.targetName">{{ item.targetName }}</span>
                </div>
                <div class="flow-amount">
                  ¥ {{ (item.value || 0).toLocaleString() }}
                  <span class="count-tag">({{ item.count }}笔)</span>
                </div>
              </div>
            </li>
          </ul>
        </el-tab-pane>

        <el-tab-pane label="按频次 (Top 10)" name="count">
          <ul class="money-flow-top-list">
            <li
              v-for="(item, index) in topFlowsByCount"
              :key="`${item.source}-${item.target}-${index}`"
              class="money-flow-clickable-flow"
              @click="$emit('flow-click', item)"
            >
              <span class="rank">{{ index + 1 }}</span>
              <div class="flow-info">
                <div class="flow-nodes">
                  <span class="node-source" :title="item.sourceName">{{ item.sourceName }}</span>
                  <span class="arrow">→</span>
                  <span class="node-target" :title="item.targetName">{{ item.targetName }}</span>
                </div>
                <div class="flow-amount">
                  {{ (item.count || 0) }} 笔
                  <span class="amount-tag">(¥ {{ (item.value || 0).toLocaleString() }})</span>
                </div>
              </div>
            </li>
          </ul>
        </el-tab-pane>
      </el-tabs>

      <div v-if="linkCount > 10" class="money-flow-view-all-wrapper">
        <el-button link type="primary" @click="$emit('show-all-flows')">
          查看全部 {{ linkCount }} 笔流向 >>
        </el-button>
      </div>

      <div v-if="hasCycles || detectedCycles.length > 0" class="money-flow-alert-box">
        ⚠️ 检测到资金回流/闭环，请注意排查洗钱风险。

        <div v-if="detectedCycles.length > 0" class="money-flow-cycle-list">
          <div v-for="(cycle, idx) in detectedCycles" :key="idx" class="money-flow-cycle-item">
            <span class="cycle-index">#{{ idx + 1 }}</span>
            <span class="cycle-path">
              {{ cycle.map(id => getDisplayName(id)).join(' → ') }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MoneyFlowDirection, MoneyFlowLink } from '@/types/moneyFlow'

const props = defineProps<{
  visible: boolean
  targetAccount: string
  direction: MoneyFlowDirection
  filterAmountOp: string
  filterAmountVal?: number
  nodeCount: number
  linkCount: number
  rankTab: string
  topFlowsByAmount: MoneyFlowLink[]
  topFlowsByCount: MoneyFlowLink[]
  hasCycles: boolean
  detectedCycles: string[][]
  getDisplayName: (id: string) => string
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'update:rankTab': [value: string]
  'show-all-flows': []
  'flow-click': [item: MoneyFlowLink]
}>()

const visibleModel = computed({
  get: () => props.visible,
  set: value => emit('update:visible', value),
})

const rankTabModel = computed({
  get: () => props.rankTab,
  set: value => emit('update:rankTab', value),
})

const directionLabel = computed(() => {
  if (props.direction === 'out') return '资金流出'
  if (props.direction === 'in') return '资金流入'
  return '双向往来'
})
</script>
