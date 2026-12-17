/**
 * @file PivotDrilldownModal.vue
 * @description 透视表数据钻取对话框
 * @author xq
 * @date 2026-03-31
 */

<template>
  <el-dialog
    v-model="visible"
    :title="title || '明细数据'"
    width="90%"
    class="pivot-drilldown-dialog"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <div class="drilldown-content">
      <el-tabs v-model="activeTab" type="card" closable @tab-remove="handleTabRemove" class="drilldown-tabs">
        <el-tab-pane label="统计明细" name="main" :closable="false">
          <PivotDrilldownTablePane
            :rows="data"
            :columns="vColumns"
            :export-options="exportOpts"
            table-name="pivot_drilldown"
            reverse-label="反溯 (以交易对手为主体)"
            @reverse-trace="handleReverseTrace"
          />
        </el-tab-pane>

        <el-tab-pane
          v-for="tab in reverseTabs"
          :key="tab.id"
          :label="tab.title"
          :name="tab.id"
        >
          <PivotDrilldownTablePane
            :rows="tab.data"
            :columns="getColumnsForData(tab.data)"
            :subject="tab.subject"
            :highlight-id="tab.highlightId"
            table-name="pivot_reverse_trace"
            reverse-label="再次反溯 (新主体)"
            @reverse-trace="handleReverseTrace"
          />
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { ElDialog, ElTabs, ElTabPane } from 'element-plus'
import PivotDrilldownTablePane from './components/PivotDrilldownTablePane.vue'
import { usePivotDrilldownReverseTrace } from './composables/usePivotDrilldownReverseTrace'
import {
  createPivotDrilldownColumns,
  createPivotDrilldownExportOptions,
} from './utils/pivotDrilldownPresentation'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  data: {
    type: Array as PropType<any[]>,
    default: () => []
  },
  title: {
    type: String,
    default: '明细数据'
  },
  caseId: {
    type: String,
    default: ''
  },
  dataType: {
    type: String,
    default: ''
  }
})

const emit = defineEmits<{
  'update:visible': [value: boolean]
}>()

const visible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value)
})

const vColumns = computed(() => createPivotDrilldownColumns(props.data, props.dataType))
const exportOpts = computed(() => createPivotDrilldownExportOptions(props.caseId, props.dataType))

const getColumnsForData = (data: any[]) => createPivotDrilldownColumns(data, props.dataType)
const {
  activeTab,
  reverseTabs,
  handleTabRemove,
  handleReverseTrace,
} = usePivotDrilldownReverseTrace({
  getCaseId: () => props.caseId,
})
</script>
