<template>
  <div class="short-time-view">
    <AnalysisPanelToolbar title="短时间收支分析">
      <span class="control-label">时间窗口</span>
      <el-input-number
        v-model="windowHoursModel"
        class="analysis-control-w-110"
        size="small"
        :min="1"
        :max="720"
      />
      <span class="control-label">小时</span>
      <span class="control-label">交易金额&gt;=</span>
      <el-input-number
        v-model="minAmountModel"
        class="analysis-control-w-140"
        size="small"
        :min="0"
        :max="999999999"
      />
      <span class="control-label">金额容差</span>
      <el-input-number
        v-model="amountToleranceModel"
        class="analysis-control-w-130"
        size="small"
        :min="0"
        :max="999999999"
      />
      <span class="control-label">比例</span>
      <el-input-number
        v-model="minRatioModel"
        class="analysis-control-w-100"
        size="small"
        :min="0"
        :max="10"
        :step="0.05"
      />
      <span class="control-label">-</span>
      <el-input-number
        v-model="maxRatioModel"
        class="analysis-control-w-100"
        size="small"
        :min="0"
        :max="10"
        :step="0.05"
      />
      <el-button
        type="primary"
        size="small"
        :loading="loading"
        @click="$emit('run')"
      >
        查询
      </el-button>
    </AnalysisPanelToolbar>

    <div class="short-time-table">
      <el-table
        :data="rows"
        border
        height="100%"
        v-loading="loading"
        empty-text="暂无短时间收支关联流水"
      >
        <el-table-column prop="index" label="序号" width="70" align="center" />
        <el-table-column prop="accountName" label="本方户名" min-width="130" show-overflow-tooltip />
        <el-table-column prop="cardNumber" label="本方卡号" min-width="200" show-overflow-tooltip />
        <el-table-column label="收入流水" min-width="250" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="relation-cell-main">{{ row.incomeTime }}</div>
            <div class="relation-cell-sub">{{ row.incomeOpponent || '-' }}</div>
            <div class="relation-cell-sub">{{ row.incomeSummary || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="收入金额" width="130" align="right">
          <template #default="{ row }">
            <span class="amount-in">{{ formatAmount(row.incomeAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="支出流水" min-width="250" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="relation-cell-main">{{ row.expenseTime }}</div>
            <div class="relation-cell-sub">{{ row.expenseOpponent || '-' }}</div>
            <div class="relation-cell-sub">{{ row.expenseSummary || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="支出金额" width="130" align="right">
          <template #default="{ row }">
            <span class="amount-out">{{ formatAmount(row.expenseAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="timeDiffText" label="时间差" width="110" align="center" />
        <el-table-column label="金额差" width="120" align="right">
          <template #default="{ row }">
            {{ formatAmount(row.amountDiff) }}
          </template>
        </el-table-column>
        <el-table-column label="收支比例" width="110" align="center">
          <template #default="{ row }">
            {{ Number(row.matchRatio || 0).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column prop="riskScore" label="风险分" width="90" align="center" />
        <el-table-column label="明细" width="90" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$emit('open-detail', row)">
              查看
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup>
import AnalysisPanelToolbar from './AnalysisPanelToolbar.vue'
import { usePanelModel } from '../composables/usePanelModel'
import { formatAmount } from '../utils/analysisFormatters'

const props = defineProps({
  rows: {
    type: Array,
    default: () => []
  },
  windowHours: {
    type: Number,
    default: 24
  },
  minAmount: {
    type: Number,
    default: 1000
  },
  amountTolerance: {
    type: Number,
    default: 100
  },
  minRatio: {
    type: Number,
    default: 0.8
  },
  maxRatio: {
    type: Number,
    default: 1.2
  },
  loading: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'update:windowHours',
  'update:minAmount',
  'update:amountTolerance',
  'update:minRatio',
  'update:maxRatio',
  'run',
  'open-detail'
])

const windowHoursModel = usePanelModel(props, emit, 'windowHours')
const minAmountModel = usePanelModel(props, emit, 'minAmount')
const amountToleranceModel = usePanelModel(props, emit, 'amountTolerance')
const minRatioModel = usePanelModel(props, emit, 'minRatio')
const maxRatioModel = usePanelModel(props, emit, 'maxRatio')
</script>
