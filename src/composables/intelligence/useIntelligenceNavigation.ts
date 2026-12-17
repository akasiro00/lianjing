export type IntelligenceEmitFn = (event: string, ...args: any[]) => void

export function useIntelligenceNavigation(emit: IntelligenceEmitFn) {
  const openMoneyFlow = () => {
    emit('open-tab', {
      id: 'money-flow',
      title: '资金穿透分析',
      icon: 'Money',
      componentName: 'MoneyFlow',
    })
  }

  const openTraceAnalysis = () => {
    emit('open-tab', {
      id: 'trace-analysis',
      title: '资金链路追踪',
      icon: 'Connection',
      componentName: 'TransactionTraceView',
    })
  }

  const openPivotTable = () => {
    emit('open-tab', {
      id: 'pivot-table',
      title: '数据透视表',
      icon: 'DataBoard',
      componentName: 'PivotTableDesigner',
    })
  }

  return {
    openMoneyFlow,
    openTraceAnalysis,
    openPivotTable,
  }
}
