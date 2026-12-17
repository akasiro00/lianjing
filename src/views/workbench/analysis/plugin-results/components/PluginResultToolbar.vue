<template>
  <div class="plugin-result-toolbar">
    <div class="plugin-result-title">
      <span>{{ plugin?.name || '分析结果' }}</span>
      <small v-if="summaryText || viewLabel">{{ summaryText || viewLabel }}</small>
    </div>

    <div v-if="headerStats.length" class="plugin-result-header-stats">
      <span
        v-for="item in headerStats"
        :key="item.label"
        class="header-stat-item"
      >
        <em>{{ item.label }}</em>
        <strong>{{ formatAmount(item.amount) }}</strong>
        <small>{{ item.count }} 笔</small>
      </span>
    </div>

    <div class="plugin-result-controls">
      <PluginParamField
        v-for="param in paramDefs"
        :key="getPluginParamKey(param)"
        :field="param"
        :model-value="pluginParams[getPluginParamKey(param)]"
        size="small"
        layout="inline"
        field-class="plugin-result-param-field"
        @update:model-value="updateParam(param, $event)"
      />
      <el-button
        type="primary"
        size="small"
        :loading="loading"
        @click="$emit('run')"
      >
        查询
      </el-button>
      <el-button
        v-if="loading"
        size="small"
        @click="$emit('cancel')"
      >
        取消
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import PluginParamField from '../../components/PluginParamField.vue'
import { getPluginParamKey, type PluginParamFieldDef } from '../../utils/pluginParams'
import {
  formatAmount,
  formatPluginResultSummary,
  type PluginHeaderStat,
} from '../utils/pluginResultPresentation'

const props = defineProps<{
  plugin: any
  meta: Record<string, any>
  viewLabel: string
  headerStats: PluginHeaderStat[]
  paramDefs: PluginParamFieldDef[]
  pluginParams: Record<string, unknown>
  loading: boolean
}>()

const emit = defineEmits<{
  'update:pluginParams': [value: Record<string, unknown>]
  run: []
  cancel: []
}>()

const summaryText = computed(() => formatPluginResultSummary(props.meta?.summary))

const updateParam = (param: PluginParamFieldDef, value: unknown) => {
  const key = getPluginParamKey(param)
  if (!key) return

  emit('update:pluginParams', {
    ...props.pluginParams,
    [key]: value,
  })
}
</script>
