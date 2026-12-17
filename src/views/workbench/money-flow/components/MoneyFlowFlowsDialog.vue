<template>
  <el-dialog
    v-model="visibleModel"
    title="📊 所有资金流向列表"
    width="900px"
    append-to-body
  >
    <el-table
      :data="flows"
      height="600"
      stripe
      class="money-flow-clickable-table"
      @row-click="$emit('flow-click', $event)"
    >
      <el-table-column type="index" label="排名" width="80" />
      <el-table-column prop="source" label="发起方" sortable show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.sourceName }} <br>
          <span class="money-flow-sub-text">{{ row.source }}</span>
        </template>
      </el-table-column>
      <el-table-column label="" width="40">
        <template #default>➡️</template>
      </el-table-column>
      <el-table-column prop="target" label="接收方" sortable show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.targetName }} <br>
          <span class="money-flow-sub-text">{{ row.target }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="value" label="总金额" sortable width="150" align="right">
        <template #default="{ row }">
          <span class="money-flow-amount-text">¥ {{ (row.value || 0).toLocaleString() }}</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100" align="center">
        <template #default>
          <el-button link type="primary">查看明细</el-button>
        </template>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MoneyFlowLink } from '@/types/moneyFlow'

const props = defineProps<{
  visible: boolean
  flows: MoneyFlowLink[]
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'flow-click': [item: MoneyFlowLink]
}>()

const visibleModel = computed({
  get: () => props.visible,
  set: value => emit('update:visible', value),
})
</script>
