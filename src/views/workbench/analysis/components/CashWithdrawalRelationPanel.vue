<template>
  <div class="cash-relation-view">
    <AnalysisPanelToolbar title="取现关联分析">
      <span class="control-label">窗口</span>
      <el-select v-model="windowModeModel" class="analysis-control-w-120" size="small">
        <el-option label="转出后" value="after" />
        <el-option label="前后窗口" value="around" />
        <el-option label="同日" value="same_day" />
      </el-select>
      <el-input-number
        v-model="windowHoursModel"
        class="analysis-control-w-110"
        size="small"
        :min="1"
        :max="720"
        :disabled="windowMode === 'same_day'"
      />
      <span class="control-label">小时</span>
      <span class="control-label">金额容差</span>
      <el-input-number
        v-model="amountToleranceModel"
        class="analysis-control-w-130"
        size="small"
        :min="0"
        :max="1000000"
      />
      <span class="control-label">取现置信度</span>
      <el-select
        v-model="confidenceLevelsModel"
        class="analysis-control-w-150"
        multiple
        collapse-tags
        size="small"
      >
        <el-option label="高" value="high" />
        <el-option label="中" value="medium" />
        <el-option label="低" value="low" />
      </el-select>
      <el-switch
        v-model="enableCombinationModel"
        size="small"
        active-text="组合"
      />
      <el-button
        type="primary"
        size="small"
        :loading="loading"
        @click="$emit('run')"
      >
        搜索
      </el-button>
    </AnalysisPanelToolbar>

    <div class="cash-relation-table">
      <el-table
        :data="rows"
        border
        height="100%"
        v-loading="loading"
        empty-text="暂无取现关联结果"
      >
        <el-table-column prop="index" label="序号" width="70" align="center" />
        <el-table-column prop="relationType" label="关联类型" width="150" show-overflow-tooltip />
        <el-table-column label="转出信息" min-width="260" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="cash-relation-cell-main">{{ row.transferSubjectText }}</div>
            <div class="cash-relation-cell-sub">{{ row.transferCardText }}</div>
            <div class="cash-relation-cell-sub">{{ row.transferTimeText }}</div>
          </template>
        </el-table-column>
        <el-table-column label="转出金额" width="130" align="right">
          <template #default="{ row }">
            <span class="amount-out">{{ formatAmount(row.transferAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="transferOpponentText" label="转出对方" min-width="180" show-overflow-tooltip />
        <el-table-column label="取现信息" min-width="260" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="cash-relation-cell-main">{{ row.cashSubjectText }}</div>
            <div class="cash-relation-cell-sub">{{ row.cashCardText }}</div>
            <div class="cash-relation-cell-sub">{{ row.cashTimeText }}</div>
          </template>
        </el-table-column>
        <el-table-column label="取现金额" width="130" align="right">
          <template #default="{ row }">
            <span class="amount-in">{{ formatAmount(row.cashAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="timeDiffText" label="时间差" width="120" align="center" />
        <el-table-column label="金额差" width="120" align="right">
          <template #default="{ row }">
            {{ formatAmount(row.amountDiff) }}
          </template>
        </el-table-column>
        <el-table-column label="置信度" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="getCashConfidenceTagType(row.confidence)" size="small">
              {{ getCashConfidenceLabel(row.confidence) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="风险分" width="100" align="center">
          <template #default="{ row }">
            <span class="cash-risk-score">{{ row.riskScore }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="reasonText" label="识别依据" min-width="220" show-overflow-tooltip />
        <el-table-column label="明细" width="90" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$emit('open-detail', row)">
              查看
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <footer class="cash-relation-pagination">
      <el-button size="small" :disabled="!canPrevious || loading" @click="$emit('previous')">上一页</el-button>
      <span>第 {{ page }} 页</span>
      <el-button size="small" :disabled="!canNext || loading" @click="$emit('next')">下一页</el-button>
    </footer>
  </div>
</template>

<script setup>
import AnalysisPanelToolbar from './AnalysisPanelToolbar.vue'
import { usePanelModel } from '../composables/usePanelModel'
import { formatAmount } from '../utils/analysisFormatters'
import {
  getCashConfidenceLabel,
  getCashConfidenceTagType
} from '../utils/transactionRelations'

const props = defineProps({
  rows: {
    type: Array,
    default: () => []
  },
  windowMode: {
    type: String,
    default: 'after'
  },
  windowHours: {
    type: Number,
    default: 24
  },
  amountTolerance: {
    type: Number,
    default: 100
  },
  confidenceLevels: {
    type: Array,
    default: () => ['high', 'medium']
  },
  enableCombination: {
    type: Boolean,
    default: true
  },
  loading: {
    type: Boolean,
    default: false
  },
  page: {
    type: Number,
    default: 1
  },
  canPrevious: {
    type: Boolean,
    default: false
  },
  canNext: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'update:windowMode',
  'update:windowHours',
  'update:amountTolerance',
  'update:confidenceLevels',
  'update:enableCombination',
  'run',
  'previous',
  'next',
  'open-detail'
])

const windowModeModel = usePanelModel(props, emit, 'windowMode')
const windowHoursModel = usePanelModel(props, emit, 'windowHours')
const amountToleranceModel = usePanelModel(props, emit, 'amountTolerance')
const confidenceLevelsModel = usePanelModel(props, emit, 'confidenceLevels')
const enableCombinationModel = usePanelModel(props, emit, 'enableCombination')
</script>

<style scoped>
.cash-relation-view {
  display: flex;
  min-height: 0;
  height: 100%;
  flex-direction: column;
}

.cash-relation-table {
  min-height: 0;
  flex: 1;
}

.cash-relation-pagination {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-secondary);
}
</style>
