import { computed, ref, type Ref } from 'vue'
import {
  Connection,
  DataAnalysis,
  Document,
  Histogram,
  List,
  Money,
  Operation,
  Search,
  Tickets,
  TrendCharts,
  User,
} from '@element-plus/icons-vue'
import type { Component } from 'vue'

const toolIconMap: Record<string, Component> = {
  Connection,
  DataAnalysis,
  Document,
  Histogram,
  List,
  Money,
  Operation,
  Search,
  Tickets,
  TrendCharts,
  User,
}

export function useAnalysisSidebarPlugins(allPlugins: Ref<any[]>) {
  const activeModel = ref('system')

  const systemTools = computed(() => allPlugins.value
    .filter(plugin => (!plugin.source || plugin.source === 'system') && isAnalysisSidebarPlugin(plugin))
    .sort((left, right) => Number(left.ui?.order ?? left.order ?? 999) - Number(right.ui?.order ?? right.order ?? 999))
    .map(plugin => ({
      ...plugin,
      icon: plugin.ui?.icon || plugin.icon || 'DataAnalysis',
    })))

  const userPlugins = computed(() => allPlugins.value.filter(plugin => plugin.source === 'user'))
  const sidebarItems = computed(() => [
    { name: 'system', title: '分析工具' },
    { name: 'user', title: '用户算法', count: userPlugins.value.length },
  ])

  const resolveToolIcon = (icon: string) => toolIconMap[icon] || toolIconMap.DataAnalysis

  return {
    activeModel,
    resolveToolIcon,
    systemTools,
    userPlugins,
    sidebarItems,
  }
}

function isAnalysisSidebarPlugin(plugin: any) {
  if (plugin.ui?.showInAnalysisSidebar === false) return false
  return plugin.ui?.showInAnalysisSidebar === true || plugin.category === 'analysis-center'
}
