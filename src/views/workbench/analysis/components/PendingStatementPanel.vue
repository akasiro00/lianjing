<template>
  <div class="pending-statement-view">
    <AnalysisPanelToolbar title="待调单分析">
      <el-input
        v-model="keywordsModel"
        class="analysis-control-w-220"
        clearable
        size="small"
        placeholder="关键词，多个用空格分隔"
      />
      <span class="control-label">交易笔数&gt;=</span>
      <el-input-number
        v-model="minCountModel"
        class="analysis-control-w-120"
        size="small"
        :min="1"
        :max="999999"
      />
      <span class="control-label">交易金额&gt;=</span>
      <el-input-number
        v-model="minAmountModel"
        class="analysis-control-w-150"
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
        搜索
      </el-button>
    </AnalysisPanelToolbar>

    <div class="pending-statement-table">
      <el-table
        :data="pagedRows"
        border
        height="100%"
        v-loading="loading"
        empty-text="暂无待调单分析结果"
      >
        <el-table-column prop="index" label="序号" width="70" align="center" />
        <el-table-column prop="opponentAccount" label="对方卡号/账号" min-width="210" show-overflow-tooltip />
        <el-table-column prop="opponentName" label="对方姓名" min-width="160" show-overflow-tooltip />
        <el-table-column prop="opponentIdCard" label="对方证件号码" min-width="180" show-overflow-tooltip />
        <el-table-column prop="transactionCount" label="总交易次数" width="130" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$emit('open-detail', row)">
              {{ row.transactionCount }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column prop="totalAmount" label="总交易金额" width="150" align="right">
          <template #default="{ row }">
            {{ formatAmount(row.totalAmount) }}
          </template>
        </el-table-column>
        <el-table-column prop="opponentBank" label="对方所属银行" min-width="220" show-overflow-tooltip />
        <el-table-column label="涉及本方" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ formatCompactList(row.subjectNames) }}
          </template>
        </el-table-column>
        <el-table-column prop="firstTime" label="首次交易时间" width="170" show-overflow-tooltip />
        <el-table-column prop="lastTime" label="末次交易时间" width="170" show-overflow-tooltip />
      </el-table>
      <div class="inline-table-pagination">
        <el-pagination
          v-model:current-page="pageModel"
          v-model:page-size="pageSizeModel"
          :page-sizes="pageSizes"
          :total="rows.length"
          layout="total, sizes, prev, pager, next, jumper"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

import AnalysisPanelToolbar from './AnalysisPanelToolbar.vue'
import { usePanelModel } from '../composables/usePanelModel'
import { formatAmount, formatCompactList } from '../utils/analysisFormatters'

const props = defineProps({
  rows: {
    type: Array,
    default: () => []
  },
  keywords: {
    type: String,
    default: ''
  },
  minCount: {
    type: Number,
    default: 100
  },
  minAmount: {
    type: Number,
    default: 0
  },
  page: {
    type: Number,
    default: 1
  },
  pageSize: {
    type: Number,
    default: 100
  },
  pageSizes: {
    type: Array,
    default: () => [50, 100, 200, 500]
  },
  loading: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'update:keywords',
  'update:minCount',
  'update:minAmount',
  'update:page',
  'update:pageSize',
  'run',
  'open-detail'
])

const keywordsModel = usePanelModel(props, emit, 'keywords')
const minCountModel = usePanelModel(props, emit, 'minCount')
const minAmountModel = usePanelModel(props, emit, 'minAmount')
const pageModel = usePanelModel(props, emit, 'page')
const pageSizeModel = usePanelModel(props, emit, 'pageSize')

const pagedRows = computed(() => {
  const start = (props.page - 1) * props.pageSize
  return props.rows.slice(start, start + props.pageSize)
})
</script>
