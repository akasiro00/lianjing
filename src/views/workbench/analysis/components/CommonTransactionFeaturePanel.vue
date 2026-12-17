<template>
  <div class="common-feature-view">
    <AnalysisPanelToolbar title="共同交易特征分析">
      <span class="control-label">分析维度</span>
      <el-select v-model="dimensionModel" class="analysis-control-w-150" size="small">
        <el-option label="本方卡号" value="card_number" />
      </el-select>
      <span class="control-label">共同特征</span>
      <el-select v-model="fieldModel" class="analysis-control-w-160" size="small">
        <el-option label="对方名称" value="opponent_name" />
      </el-select>
      <span class="control-label">关联度</span>
      <el-input-number
        v-model="minDegreeModel"
        class="analysis-control-w-110"
        size="small"
        :min="2"
        :max="maxDegree"
        :controls="true"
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

    <div class="common-feature-table">
      <el-table
        :data="rows"
        border
        height="100%"
        :span-method="getSpan"
        v-loading="loading"
        empty-text="暂无共同交易特征"
      >
        <el-table-column prop="groupIndex" label="序号" width="70" align="center" />
        <el-table-column prop="subjectName" label="本方名称" min-width="140" show-overflow-tooltip />
        <el-table-column prop="cardNumber" label="分析维度(本方卡号)" min-width="210" show-overflow-tooltip />
        <el-table-column prop="commonValue" label="共同特征(对方名称)" min-width="220" show-overflow-tooltip />
        <el-table-column prop="transactionCount" label="总交易次数" width="130" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$emit('open-detail', row)">
              {{ row.transactionCount }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column prop="totalAmount" label="交易金额" width="150" align="right">
          <template #default="{ row }">
            {{ formatAmount(row.totalAmount) }}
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
  dimension: {
    type: String,
    default: 'card_number'
  },
  field: {
    type: String,
    default: 'opponent_name'
  },
  minDegree: {
    type: Number,
    default: 2
  },
  maxDegree: {
    type: Number,
    default: 2
  },
  loading: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'update:dimension',
  'update:field',
  'update:minDegree',
  'run',
  'open-detail'
])

const dimensionModel = usePanelModel(props, emit, 'dimension')
const fieldModel = usePanelModel(props, emit, 'field')
const minDegreeModel = usePanelModel(props, emit, 'minDegree')

const getSpan = ({ row, columnIndex }) => {
  if ([0, 3].includes(columnIndex)) {
    return {
      rowspan: row.groupRowspan || 0,
      colspan: row.groupRowspan ? 1 : 0
    }
  }

  return {
    rowspan: 1,
    colspan: 1
  }
}
</script>
