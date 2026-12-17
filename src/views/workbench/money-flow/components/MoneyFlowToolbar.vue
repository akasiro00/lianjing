<template>
  <div class="money-flow-header">
    <div class="money-flow-title">资金穿透分析</div>
    <div class="money-flow-controls">
      <el-input
        v-model="targetAccountModel"
        placeholder="输入账号或姓名"
        class="money-flow-target-input"
        @keyup.enter="$emit('run')"
      >
        <template #prefix>🔍</template>
      </el-input>

      <el-select v-model="directionModel" class="money-flow-direction-select">
        <el-option label="资金流出" value="out" />
        <el-option label="资金流入" value="in" />
        <el-option label="双向分析" value="both" />
      </el-select>

      <el-input-number
        v-model="depthModel"
        :min="1"
        :max="5"
        label="深度"
        class="money-flow-depth-input"
      />

      <el-popover placement="bottom" title="高级筛选" width="300" trigger="click">
        <template #reference>
          <el-button>🌪️ 筛选</el-button>
        </template>

        <div class="money-flow-filter-panel">
          <div class="money-flow-filter-row">
            <span class="label">金额:</span>
            <el-select v-model="filterAmountOpModel" class="money-flow-filter-operator" size="small">
              <el-option label=">" value=">" />
              <el-option label=">=" value=">=" />
              <el-option label="=" value="=" />
              <el-option label="<=" value="<=" />
              <el-option label="<" value="<" />
            </el-select>
            <el-input-number
              v-model="filterAmountValModel"
              :min="0"
              class="money-flow-filter-amount"
              size="small"
              placeholder="金额"
              :controls="false"
            />
          </div>

          <div class="money-flow-filter-row">
            <span class="label">对象:</span>
            <el-select v-model="filterOppModeModel" class="money-flow-filter-operator" size="small">
              <el-option label="包含" value="include" />
              <el-option label="排除" value="exclude" />
            </el-select>
            <el-input
              v-model="filterOppKeywordsModel"
              class="money-flow-filter-keywords"
              size="small"
              placeholder="姓名 (支持空格/逗号分隔)"
            />
          </div>

          <div class="money-flow-filter-actions">
            <el-button size="small" type="primary" link @click="$emit('reset-filters')">重置条件</el-button>
          </div>
        </div>
      </el-popover>

      <el-button type="primary" :loading="loading" @click="$emit('run')">开始分析</el-button>
      <el-button v-if="hasData" @click="$emit('show-summary')">分析解读</el-button>
      <el-button v-if="hasData" :loading="exporting" @click="$emit('export-report')">导出报告</el-button>
      <el-button :loading="cycleLoading" @click="$emit('detect-cycles')">闭环检测</el-button>
      <el-button
        type="warning"
        plain
        :loading="interestChainLoading"
        title="自动识别白手套与隐形路径"
        @click="$emit('interest-chain-analysis')"
      >
        🕵️ 利益链深挖
      </el-button>
      <el-button
        type="danger"
        :loading="investigativeLoading"
        title="生成专家级多维研判意见书"
        @click="$emit('investigative-report')"
      >
        📝 一键研判
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MoneyFlowDirection } from '@/types/moneyFlow'

const props = defineProps<{
  targetAccount: string
  direction: MoneyFlowDirection
  depth: number
  filterAmountOp: string
  filterAmountVal?: number
  filterOppMode: string
  filterOppKeywords: string
  loading: boolean
  exporting: boolean
  cycleLoading: boolean
  interestChainLoading: boolean
  investigativeLoading: boolean
  hasData: boolean
}>()

const emit = defineEmits<{
  'update:targetAccount': [value: string]
  'update:direction': [value: MoneyFlowDirection]
  'update:depth': [value: number]
  'update:filterAmountOp': [value: string]
  'update:filterAmountVal': [value: number | undefined]
  'update:filterOppMode': [value: string]
  'update:filterOppKeywords': [value: string]
  run: []
  'show-summary': []
  'export-report': []
  'detect-cycles': []
  'interest-chain-analysis': []
  'investigative-report': []
  'reset-filters': []
}>()

const targetAccountModel = computed({
  get: () => props.targetAccount,
  set: value => emit('update:targetAccount', value),
})

const directionModel = computed({
  get: () => props.direction,
  set: value => emit('update:direction', value),
})

const depthModel = computed({
  get: () => props.depth,
  set: value => emit('update:depth', value),
})

const filterAmountOpModel = computed({
  get: () => props.filterAmountOp,
  set: value => emit('update:filterAmountOp', value),
})

const filterAmountValModel = computed({
  get: () => props.filterAmountVal,
  set: value => emit('update:filterAmountVal', value),
})

const filterOppModeModel = computed({
  get: () => props.filterOppMode,
  set: value => emit('update:filterOppMode', value),
})

const filterOppKeywordsModel = computed({
  get: () => props.filterOppKeywords,
  set: value => emit('update:filterOppKeywords', value),
})
</script>
