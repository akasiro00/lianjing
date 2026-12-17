import { markRaw } from 'vue'

import Dashboard from '../Dashboard.vue'
import DataFavorites from '../DataFavorites.vue'
import DataImport from '../DataImport.vue'
import DataWarehouse from '../DataWarehouse.vue'
import TemplateManage from '../TemplateManage.vue'
import Analysis from '../Analysis.vue'
import IntelligenceCenter from '../IntelligenceCenter.vue'
import ToolsView from '../Tools.vue'
import Profile from '../Profile.vue'
import MoneyFlow from '../MoneyFlow.vue'
import TraceAnalysis from '../TraceAnalysis.vue'
import TransactionTraceView from '../analysis/TransactionTraceView.vue'
import PivotTableDesigner from '../analysis/PivotTableDesigner.vue'
import BankTransactionDetail from '../analysis/BankTransactionDetail.vue'
import BankPivotAnalysis from '../analysis/BankPivotAnalysis.vue'

import StorageSettings from '../../settings/StorageSettings.vue'
import SystemLogs from '../../settings/SystemLogs.vue'
import SchemaManager from '../../settings/SchemaManager.vue'
import FieldMappingEditor from '../../settings/FieldMappingEditor.vue'
import ConfigManagement from '../../settings/ConfigManagement.vue'
import DocumentPasswordSettings from '../../settings/DocumentPasswordSettings.vue'

export interface WorkbenchTab {
  id: string
  title: string
  component: any
  props?: Record<string, any>
  closable: boolean
}

type TabDefinition = {
  title: string
  component: any
}

const staticTabDefinitions: Record<string, TabDefinition> = {
  import: { title: '数据导入', component: DataImport },
  'data-view': { title: '数据中心', component: DataWarehouse },
  'data-favorites': { title: '数据收藏', component: DataFavorites },
  template: { title: '模版管理', component: TemplateManage },
  analysis: { title: '智能分析', component: Analysis },
  profile: { title: '情报研判', component: IntelligenceCenter },
  'profile-view': { title: '人物档案', component: Profile },
  'money-flow': { title: '资金穿透分析', component: MoneyFlow },
  'trace-analysis': { title: '活动轨迹分析', component: TraceAnalysis },
  'transaction-trace': { title: '资金链路追踪', component: TransactionTraceView },
  'pivot-table': { title: '数据透视表', component: PivotTableDesigner },
  tools: { title: '辅助工具', component: ToolsView },
  'settings-storage': { title: '存储设置', component: StorageSettings },
  'settings-logs': { title: '系统日志', component: SystemLogs },
  'settings-schema': { title: '数据类型', component: SchemaManager },
  'settings-field': { title: '字典映射', component: FieldMappingEditor },
  'settings-passwords': { title: '密码管理', component: DocumentPasswordSettings },
  'settings-config': { title: '配置管理', component: ConfigManagement },
}

const dynamicTabDefinitions: Record<string, (props: Record<string, any>) => TabDefinition> = {
  'bank-transaction-detail': props => ({
    title: props.title || '交易流水明细',
    component: BankTransactionDetail,
  }),
  'bank-pivot-analysis': props => ({
    title: props.title || '统计面板',
    component: BankPivotAnalysis,
  }),
}

export const createWorkbenchHomeTab = (): WorkbenchTab => ({
  id: 'dashboard',
  title: '工作台首页',
  component: markRaw(Dashboard),
  closable: false,
})

export const createWorkbenchTab = (
  type: string,
  props: Record<string, any> = {},
): WorkbenchTab | null => {
  const definition = dynamicTabDefinitions[type]?.(props) || staticTabDefinitions[type]
  if (!definition) return null

  return {
    id: String(props.tabId || type),
    title: definition.title,
    component: markRaw(definition.component),
    props,
    closable: true,
  }
}
