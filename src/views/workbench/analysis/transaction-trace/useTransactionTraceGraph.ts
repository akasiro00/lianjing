import { onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import type {
  WorkbenchGraphData,
  WorkbenchGraphNode
} from '@/views/workbench/components/relationship-graph/types'
import {
  buildRootTraceNode,
  cloneTracePayload,
  createTraceTransferEdge,
  formatTraceAmount,
  mergeTraceEdge,
  mergeTraceNode,
  toTraceId
} from './transactionTraceGraph'

type SourceRef<T> = {
  readonly value: T
}

type TraceDirection = 'source' | 'target'

type UseTransactionTraceGraphOptions = {
  rootTransaction: SourceRef<any>
  caseId: SourceRef<string | number | undefined>
}

const getTraceRows = (response: any) => {
  if (!response?.success || !Array.isArray(response.data)) return []
  return response.data
}

export function useTransactionTraceGraph({
  rootTransaction,
  caseId
}: UseTransactionTraceGraphOptions) {
  const graphData = ref<WorkbenchGraphData>({ nodes: [], edges: [] })
  const drawerVisible = ref(false)
  const selectedNode = ref<WorkbenchGraphNode | null>(null)
  const timeWindow = ref(48)

  const addNode = (node: WorkbenchGraphNode) => {
    mergeTraceNode(graphData.value, node, rootTransaction.value)
  }

  const addEdge = (source: string, target: string, label: string) => {
    return mergeTraceEdge(graphData.value, createTraceTransferEdge(source, target, label))
  }

  const initGraph = () => {
    const rootNode = buildRootTraceNode(rootTransaction.value)
    if (rootNode) addNode(rootNode)
  }

  const resetGraph = () => {
    graphData.value = { nodes: [], edges: [] }
    initGraph()
  }

  const openNodeDrawer = (node: WorkbenchGraphNode) => {
    selectedNode.value = node
    drawerVisible.value = true
  }

  const handleExpandNode = (nodeId: string) => {
    const node = graphData.value.nodes.find((item) => item.id === nodeId)
    if (node) openNodeDrawer(node)
  }

  const handleNodeClick = (node: WorkbenchGraphNode) => {
    openNodeDrawer(node)
  }

  const appendTraceRows = (
    rows: any[],
    node: WorkbenchGraphNode,
    direction: TraceDirection
  ) => {
    let count = 0

    rows.forEach((transaction) => {
      const sourceId = direction === 'source'
        ? toTraceId(transaction.display_card || transaction.opponent_card_number)
        : toTraceId(node.id)
      const targetId = direction === 'source'
        ? toTraceId(node.id)
        : toTraceId(transaction.display_card || transaction.opponent_card_number)

      if (!sourceId || !targetId || sourceId === 'NA' || targetId === 'NA') return

      addNode({
        id: direction === 'source' ? sourceId : targetId,
        name: direction === 'source' ? sourceId : targetId,
        display_label: transaction.display_name || transaction.opponent_name,
        type: 'account',
        ...transaction
      })

      const added = addEdge(
        sourceId,
        targetId,
        transaction.amount ? `¥${formatTraceAmount(transaction.amount)}` : '转账'
      )
      if (added) count += 1
    })

    return count
  }

  const runTrace = async (direction: TraceDirection) => {
    const node = selectedNode.value
    if (!window.electronAPI || !caseId.value || !node) return

    try {
      const cleanNode = cloneTracePayload(node)
      const response = direction === 'source'
        ? await window.electronAPI.analysis.traceSource(caseId.value, cleanNode, { timeWindowHours: timeWindow.value })
        : await window.electronAPI.analysis.traceTarget(caseId.value, cleanNode, { timeWindowHours: timeWindow.value })
      const rows = getTraceRows(response)

      if (rows.length === 0) {
        ElMessage.warning(direction === 'source' ? '未找到来源记录' : '未找到去向记录')
        return
      }

      const count = appendTraceRows(rows, node, direction)
      ElMessage.success(`发现 ${count} 条${direction === 'source' ? '来源' : '去向'}记录`)
      drawerVisible.value = false
    } catch (error: any) {
      logger.error('[TransactionTraceView] Trace failed', error)
      ElMessage.error(`追踪失败: ${error?.message || '未知错误'}`)
    }
  }

  watch(() => rootTransaction.value, (nextRoot) => {
    if (nextRoot) resetGraph()
  }, { deep: true })

  onMounted(() => {
    initGraph()
  })

  return {
    graphData,
    drawerVisible,
    selectedNode,
    timeWindow,
    resetGraph,
    handleExpandNode,
    handleNodeClick,
    traceSource: () => runTrace('source'),
    traceTarget: () => runTrace('target')
  }
}
