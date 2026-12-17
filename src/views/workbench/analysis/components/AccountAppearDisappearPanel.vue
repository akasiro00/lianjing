<template>
  <div class="account-appear-view">
    <AnalysisPanelToolbar title="新增消失账号分析">
      <span class="control-label">锚点时间</span>
      <el-date-picker
        v-model="anchorDateModel"
        class="analysis-control-w-170"
        type="date"
        size="small"
        value-format="YYYY-MM-DD"
        placeholder="默认取所选流水末日"
      />
      <span class="control-label">之后的天</span>
      <el-input-number
        v-model="daysAfterModel"
        class="analysis-control-w-110"
        size="small"
        :min="0"
        :max="365"
      />
      <span class="control-label">状态</span>
      <el-select v-model="statusModel" class="analysis-control-w-110" size="small">
        <el-option label="全部" value="all" />
        <el-option label="新增" value="new" />
        <el-option label="消失" value="disappeared" />
      </el-select>
      <span class="control-label">交易笔数&gt;=</span>
      <el-input-number
        v-model="minCountModel"
        class="analysis-control-w-110"
        size="small"
        :min="1"
        :max="999999"
      />
      <span class="control-label">交易金额&gt;=</span>
      <el-input-number
        v-model="minAmountModel"
        class="analysis-control-w-140"
        size="small"
        :min="0"
        :max="999999999"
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

    <div class="account-appear-table">
      <el-table
        :data="rows"
        border
        height="100%"
        v-loading="loading"
        empty-text="暂无新增消失账号线索"
      >
        <el-table-column prop="index" label="序号" width="70" align="center" />
        <el-table-column prop="statusLabel" label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="getAccountStatusTagType(row.status)" size="small">
              {{ row.statusLabel }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="anchorDate" label="命中锚点" width="120" align="center" />
        <el-table-column prop="accountName" label="本方户名" min-width="140" show-overflow-tooltip />
        <el-table-column prop="cardNumber" label="本方账号/卡号" min-width="210" show-overflow-tooltip />
        <el-table-column prop="bankName" label="开户机构" min-width="160" show-overflow-tooltip />
        <el-table-column prop="transactionCount" label="交易笔数" width="110" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$emit('open-detail', row)">
              {{ row.transactionCount }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column prop="totalAmount" label="交易金额" width="140" align="right">
          <template #default="{ row }">
            {{ formatAmount(row.totalAmount) }}
          </template>
        </el-table-column>
        <el-table-column prop="firstTime" label="首次交易时间" width="170" show-overflow-tooltip />
        <el-table-column prop="lastTime" label="末次交易时间" width="170" show-overflow-tooltip />
        <el-table-column prop="activeDays" label="活跃天数" width="100" align="center" />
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
  anchorDate: {
    type: String,
    default: ''
  },
  daysAfter: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    default: 'all'
  },
  minCount: {
    type: Number,
    default: 1
  },
  minAmount: {
    type: Number,
    default: 0
  },
  loading: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'update:anchorDate',
  'update:daysAfter',
  'update:status',
  'update:minCount',
  'update:minAmount',
  'run',
  'open-detail'
])

const anchorDateModel = usePanelModel(props, emit, 'anchorDate')
const daysAfterModel = usePanelModel(props, emit, 'daysAfter')
const statusModel = usePanelModel(props, emit, 'status')
const minCountModel = usePanelModel(props, emit, 'minCount')
const minAmountModel = usePanelModel(props, emit, 'minAmount')

const getAccountStatusTagType = (status) => {
  if (status === 'new') return 'success'
  if (status === 'disappeared') return 'warning'
  return 'info'
}
</script>
