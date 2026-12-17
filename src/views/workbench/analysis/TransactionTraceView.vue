<template>
  <div class="transaction-trace-view">
    <TransactionTraceHeader @reset="resetGraph" />

    <div class="transaction-trace-graph-wrapper">
      <RelationshipGraph
        :data="graphData"
        @expand-node="handleExpandNode"
        @node-dblclick="handleNodeClick"
      />
    </div>

    <TransactionTraceDrawer
      v-model="drawerVisible"
      v-model:time-window="timeWindow"
      :selected-node="selectedNode"
      @trace-source="traceSource"
      @trace-target="traceTarget"
    />
  </div>
</template>

<script setup lang="ts">
import { toRef } from 'vue'
import RelationshipGraph from '@/views/workbench/components/RelationshipGraph.vue'
import TransactionTraceDrawer from './transaction-trace/TransactionTraceDrawer.vue'
import TransactionTraceHeader from './transaction-trace/TransactionTraceHeader.vue'
import { useTransactionTraceGraph } from './transaction-trace/useTransactionTraceGraph'

const props = defineProps<{
  rootTransaction?: any
  caseId?: string | number
}>()

const {
  graphData,
  drawerVisible,
  selectedNode,
  timeWindow,
  resetGraph,
  handleExpandNode,
  handleNodeClick,
  traceSource,
  traceTarget
} = useTransactionTraceGraph({
  rootTransaction: toRef(props, 'rootTransaction'),
  caseId: toRef(props, 'caseId')
})
</script>
