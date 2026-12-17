<template>
  <div class="mutual-transaction-view">
    <AnalysisPanelToolbar title="相互交易分析">
      <span class="control-label">关联度&gt;=</span>
      <el-input-number
        v-model="minDegreeModel"
        class="analysis-control-w-120"
        size="small"
        :min="1"
        :max="999999"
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

    <div v-loading="loading" class="mutual-matrix-shell">
      <table v-if="subjects.length > 0" class="mutual-matrix">
        <thead>
          <tr>
            <th class="mutual-corner">
              <span class="corner-target">对方</span>
              <span class="corner-source">已选择本方</span>
            </th>
            <th
              v-for="target in subjects"
              :key="`target-${target.id}`"
              class="mutual-col-header"
              :title="target.name"
            >
              {{ target.name }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="`source-${row.source.id}`"
          >
            <th class="mutual-row-header" :title="row.source.name">
              {{ row.source.name }}
            </th>
            <td
              v-for="cell in row.cells"
              :key="cell.key"
              class="mutual-cell"
              :class="{ empty: !cell.stats }"
            >
              <template v-if="cell.stats">
                <div>
                  交易次数：
                  <button
                    type="button"
                    class="mutual-drilldown"
                    @click.stop="$emit('open-detail', row.source, cell.target, cell.stats)"
                  >
                    {{ cell.stats.count }}
                  </button>
                </div>
                <div>
                  转入金额：
                  <span class="mutual-number">
                    {{ formatAmount(cell.stats.inAmount) }}
                  </span>
                </div>
                <div>
                  转出金额：
                  <span class="mutual-number">
                    {{ formatAmount(cell.stats.outAmount) }}
                  </span>
                </div>
              </template>
            </td>
          </tr>
        </tbody>
      </table>

      <el-empty
        v-else
        description="请选择至少一个包含银行卡的对象"
        :image-size="90"
      />
    </div>
  </div>
</template>

<script setup>
import AnalysisPanelToolbar from './AnalysisPanelToolbar.vue'
import { usePanelModel } from '../composables/usePanelModel'
import { formatAmount } from '../utils/analysisFormatters'

const props = defineProps({
  subjects: {
    type: Array,
    default: () => []
  },
  rows: {
    type: Array,
    default: () => []
  },
  minDegree: {
    type: Number,
    default: 1
  },
  loading: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'update:minDegree',
  'run',
  'open-detail'
])

const minDegreeModel = usePanelModel(props, emit, 'minDegree')
</script>
