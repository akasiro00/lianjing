/**
 * @file pivot.ts
 * @description 数据透视表类型定义 (Electron 端)
 * @author xq
 * @date 2026-03-31
 */

/** 聚合函数类型 */
export type AggregationType =
  | 'SUM'       // 求和
  | 'COUNT'     // 计数
  | 'AVG'       // 平均值
  | 'MAX'       // 最大值
  | 'MIN'       // 最小值
  | 'CUSTOM'    // 自定义公式

/** 字段角色 */
export type FieldRole = 'row' | 'column' | 'value' | 'filter'

/** 值字段配置 */
export interface PivotValueField {
  field: string
  aggregation: AggregationType
  label?: string
  customFormula?: string  // 自定义公式，如 "SUM(amount) / COUNT(*)"
}

/** 筛选字段配置 */
export interface PivotFilterField {
  field: string
  values: any[]           // 筛选值
  operator?: 'in' | 'not_in' | 'equals' | 'not_equals'  // 筛选操作符
}

/** 透视表配置 */
export interface PivotConfig {
  id?: number | string          // 配置 ID（持久化时使用）
  caseId: string
  dataType: string              // 数据类型
  name?: string                 // 配置名称
  rowFields: string[]           // 行字段列表
  columnFields: string[]        // 列字段列表
  valueFields: PivotValueField[]
  filterFields: PivotFilterField[]
  globalSearch?: string         // 全局搜索关键字
  // 高级选项
  showSubtotals?: boolean       // 显示小计
  showGrandTotal?: boolean      // 显示总计
  emptyValueAs?: string | 0     // 空值显示
  sortBy?: 'row' | 'column'     // 排序维度
  sortOrder?: 'asc' | 'desc'    // 排序顺序
  // 元数据
  createdAt?: string
  updatedAt?: string
}

/** 透视表结果单元格 */
export interface PivotCell {
  rowKey: string          // 行键
  colKey: string          // 列键
  values: Record<string, number | null>  // 聚合值
  count?: number          // 原始记录数
}

/** 透视表结果 */
export interface PivotResult {
  config: PivotConfig
  rowHeaders: {           // 行表头
    keys: string[]        // 行键列表
    labels: string[][]    // 行标签
  }
  colHeaders: {           // 列表头
    keys: string[]        // 列键列表
    labels: string[][]    // 列标签
  }
  cells: PivotCell[]      // 数据单元格
  subtotals?: {
    rows?: Record<string, PivotCell[]>
    cols?: Record<string, PivotCell[]>
    grandTotal?: PivotCell[]
  }
  meta: {
    rowCount: number
    colCount: number
    totalTime: number     // 计算耗时 (ms)
    rawDataCount: number  // 原始数据条数
    taskId?: string       // 异步生成时的任务 ID，导出时可凭此引用主进程缓存的结果
    truncated?: boolean   // 分组数超过上限，只保留了前 truncatedToRows 组
    truncatedFromRows?: number
    truncatedToRows?: number
  }
}

/** 钻取参数 */
export interface DrilldownParams {
  caseId: string
  dataType: string
  rowFilters: Record<string, any>
  colFilters: Record<string, any>
  filterFields?: PivotFilterField[]
  globalSearch?: string
  limit?: number
}

export interface BankPivotSummaryRow {
  id: string
  groupKey: string | number
  groupLabel: string
  sortValue: number
  totalCount: number
  totalAmount: number
  inCount: number
  inAmount: number
  outCount: number
  outAmount: number
  netInAmount: number
  firstTransactionTime: string
  lastTransactionTime: string
  rowIds: Array<string | number>
}

export interface BankPivotScopeParams {
  caseId?: string
  dataType?: string
  filterFields?: PivotFilterField[]
  globalSearch?: string
}

export interface BankPivotSummaryParams extends BankPivotScopeParams {
  groupField: string
  page?: number
  pageSize?: number
  sortBy?: keyof BankPivotSummaryRow
  sortOrder?: 'asc' | 'desc'
}

export interface BankPivotSummaryResult {
  rows: BankPivotSummaryRow[]
  totalRows: number
  totalGroups: number
  page: number
  pageSize: number
  totalPages: number
}

export interface BankPivotDrilldownParams extends BankPivotScopeParams {
  groupField: string
  groupKeys: Array<string | number>
  page?: number
  pageSize?: number
  orderBy?: string
  orderDir?: 'asc' | 'desc'
}

/** 钻取明细的全量统计（跨页口径，由 SQL 聚合计算） */
export interface BankPivotDetailStats {
  count: number
  totalAmount: number
  inAmount: number
  outAmount: number
  netInAmount: number
  balance: number
  hasBalance: boolean
  startTime: string
  endTime: string
}

export interface BankPivotDrilldownResult {
  data: any[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  /** 命中全集的统计信息；前端未勾选行时应优先使用（否则只能统计当前页，口径失真） */
  stats?: BankPivotDetailStats
}

/** 字段信息 */
export interface FieldInfo {
  field: string
  label: string
  type: string            // 字段类型：string/number/date/boolean
  distinctCount?: number  // 不同值数量
}

/** 保存透视表配置请求 */
export interface SavePivotConfigRequest {
  caseId: string
  name: string
  config: Omit<PivotConfig, 'id' | 'createdAt' | 'updatedAt'>
}

/** 透视表配置列表响应 */
export interface PivotConfigList {
  id: number | string
  caseId: string
  name: string
  dataType: string
  config: PivotConfig
  createdAt: string
  updatedAt: string
}
