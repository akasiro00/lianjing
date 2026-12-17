/**
 * @file PivotTableService.ts
 * @description 数据透视表服务，负责对外编排字段读取、透视生成、钻取、配置与导出。
 */

import { injectable } from 'inversify'
import { BrowserWindow } from 'electron'
import { getCaseDatabaseInfo } from '../database/knex'
import { pivotProgressCallbacks } from '../ipc/pivot/pivotTaskState'
import { PivotAggregationService } from './PivotAggregationService'
import {
  deletePivotConfig,
  listPivotConfigs,
  loadPivotConfig,
  savePivotConfig
} from './pivot/pivotConfigStore'
import { getPivotDataTypeConfig } from './pivot/pivotDataConfig'
import { exportPivotResultToExcel } from './pivot/pivotExcelExporter'
import {
  assertAllowedPivotFields,
  extendAllowedPivotFieldsFromTable,
  getAllowedPivotFieldSet,
  PIVOT_SYSTEM_FIELDS
} from './pivot/pivotFieldGuard'
import { parsePivotCustomFormula } from './pivot/pivotFormula'
import {
  ensurePivotIndexes,
  optimizePivotSqliteConnection,
  PIVOT_PERFORMANCE_CONFIG
} from './pivot/pivotPerformance'
import {
  applyPivotFilterFields,
  applyPivotGlobalSearch
} from './pivot/pivotQueryFilters'
import { queryBankPivotDrilldown, queryBankPivotSummary } from './pivot/bankPivotQuery'
import {
  calculatePivotSubtotals,
  formatPivotFieldLabel,
  getPivotAggregationAlias,
  mapPivotColumnType,
  PIVOT_AGGREGATION_SQL,
  transformToPivotData
} from './pivot/pivotResultBuilder'
import type {
  BankPivotDrilldownParams,
  BankPivotDrilldownResult,
  BankPivotSummaryParams,
  BankPivotSummaryResult,
  DrilldownParams,
  FieldInfo,
  PivotConfig,
  PivotConfigList,
  PivotResult,
  SavePivotConfigRequest
} from '../types/pivot'

@injectable()
export class PivotTableService {
  private readonly aggService: PivotAggregationService

  constructor() {
    this.aggService = new PivotAggregationService()
  }

  async getFields(caseId: string, dataType: string): Promise<FieldInfo[]> {
    const typeConfig = await getPivotDataTypeConfig(dataType)
    if (!typeConfig) {
      throw new Error(`未知的数据类型："${dataType}"`)
    }

    const tableName = typeConfig.table
    const caseKnex = await this.getCaseKnex(caseId)
    const tableExists = await caseKnex.schema.hasTable(tableName)

    if (!tableExists) {
      console.warn(`[PivotTable] 表 ${tableName} 不存在，返回配置字段`)
      return this.getConfiguredFields(typeConfig.fields)
    }

    const sampleData = await caseKnex(tableName).limit(1).first()
    if (!sampleData) {
      return this.getConfiguredFields(typeConfig.fields)
    }

    const columns = await caseKnex.raw(`PRAGMA table_info(${tableName})`)
    const fieldInfos: FieldInfo[] = []

    for (const col of columns) {
      if (PIVOT_SYSTEM_FIELDS.includes(col.name)) continue

      fieldInfos.push({
        field: col.name,
        label: formatPivotFieldLabel(col.name),
        type: mapPivotColumnType(col.type),
        distinctCount: 0
      })
    }

    return fieldInfos
  }

  async generatePivot(config: PivotConfig, taskId?: string): Promise<PivotResult> {
    const startTime = Date.now()
    const { caseId, dataType, rowFields, columnFields, valueFields, filterFields, globalSearch } = config

    if (!caseId || !dataType) {
      throw new Error('缺少必要参数：caseId 或 dataType')
    }

    const typeConfig = await getPivotDataTypeConfig(dataType)
    if (!typeConfig) {
      throw new Error(`未知的数据类型："${dataType}"`)
    }

    const tableName = typeConfig.table
    const caseKnex = await this.getCaseKnex(caseId)
    const tableExists = await caseKnex.schema.hasTable(tableName)
    if (!tableExists) {
      throw new Error(`数据类型 "${dataType}" 的表不存在`)
    }

    const allowedFields = getAllowedPivotFieldSet(typeConfig)
    await extendAllowedPivotFieldsFromTable(caseKnex, tableName, allowedFields)
    assertAllowedPivotFields([...rowFields, ...columnFields], allowedFields, '行列字段')
    assertAllowedPivotFields(valueFields.map((valueField) => valueField.field), allowedFields, '值字段')
    assertAllowedPivotFields((filterFields || []).map((filterField) => filterField.field), allowedFields, '筛选字段')

    const groupByFields = [...rowFields, ...columnFields]
    if (groupByFields.length === 0) {
      throw new Error('至少需要选择一个行字段或列字段')
    }
    if (valueFields.length === 0) {
      throw new Error('至少需要选择一个值字段')
    }

    await ensurePivotIndexes(caseKnex, tableName, groupByFields)
    this.updateProgress(taskId, 5, '已创建索引')

    let query = caseKnex(tableName)
    query = applyPivotFilterFields(query, filterFields, allowedFields)
    query = applyPivotGlobalSearch(query, globalSearch, typeConfig, allowedFields)
    this.updateProgress(taskId, 10, '已应用筛选条件')

    const countResult = await query.clone().count('* as count').first() as any
    const rawDataCount = countResult?.count || 0
    if (rawDataCount === 0) {
      return this.createEmptyResult(config)
    }
    this.updateProgress(taskId, 15, `数据源：${rawDataCount} 条记录`)

    if (this.shouldUseMaterializedView(rawDataCount, filterFields?.length, globalSearch)) {
      const resultFromView = await this.tryGenerateFromMaterializedView(
        caseKnex,
        caseId,
        tableName,
        config,
        groupByFields,
        startTime,
        rawDataCount,
        taskId
      )
      if (resultFromView) return resultFromView
    }

    this.updateProgress(taskId, 25, '执行聚合查询...')
    const aggregations = valueFields.map(({ field, aggregation, customFormula }) => {
      const alias = getPivotAggregationAlias(field, aggregation)

      if (aggregation === 'CUSTOM' && customFormula) {
        const parsedFormula = parsePivotCustomFormula(customFormula, field, allowedFields)
        return caseKnex.raw(`${parsedFormula} as ??`, [alias])
      }

      if (!PIVOT_AGGREGATION_SQL[aggregation]) {
        throw new Error(`不支持的聚合方式：${aggregation}`)
      }

      const sqlFunc = PIVOT_AGGREGATION_SQL[aggregation] || 'COUNT'
      return caseKnex.raw(`${sqlFunc}(??) as ??`, [field, alias])
    })

    // 每组原始记录数（用于单元格 count 与钻取提示）
    aggregations.push(caseKnex.raw('COUNT(*) as ??', ['agg__rows']))
    // AVG 字段附带非空计数，供小计/总计按记录数加权合并（否则"平均值的平均"在组大小不等时失真）
    const avgCountAliases = new Set<string>()
    for (const { field, aggregation } of valueFields) {
      if (aggregation !== 'AVG') continue
      const cntAlias = `${getPivotAggregationAlias(field, aggregation)}__cnt`
      if (avgCountAliases.has(cntAlias)) continue
      avgCountAliases.add(cntAlias)
      aggregations.push(caseKnex.raw('COUNT(??) as ??', [field, cntAlias]))
    }

    this.updateProgress(taskId, 30, '数据库 GROUP BY 计算中...')
    const rawData = await query
      .select(...groupByFields, ...aggregations)
      .groupBy(...groupByFields)

    this.updateProgress(taskId, 50, '聚合完成，转换数据结果...')
    return this.processPivotResult(rawData, config, startTime, rawDataCount, taskId)
  }

  async getDrilldownData(params: DrilldownParams): Promise<any[]> {
    const { caseId, dataType, rowFilters, colFilters, filterFields, globalSearch, limit = 1000 } = params
    const typeConfig = await getPivotDataTypeConfig(dataType)
    if (!typeConfig) {
      throw new Error(`未知的数据类型："${dataType}"`)
    }

    const allowedFields = getAllowedPivotFieldSet(typeConfig)
    const tableName = typeConfig.table
    const caseKnex = await this.getCaseKnex(caseId)
    await extendAllowedPivotFieldsFromTable(caseKnex, tableName, allowedFields)
    assertAllowedPivotFields((filterFields || []).map((filterField) => filterField.field), allowedFields, '筛选字段')
    assertAllowedPivotFields(Object.keys({ ...rowFilters, ...colFilters }), allowedFields, '钻取字段')

    let query = caseKnex(tableName)
    query = applyPivotFilterFields(query, filterFields, allowedFields)
    query = applyPivotGlobalSearch(query, globalSearch, typeConfig, allowedFields)

    const allFilters = { ...rowFilters, ...colFilters }
    Object.entries(allFilters).forEach(([field, value]: [string, unknown]) => {
      if (value === null || value === '__NULL__') {
        query.whereNull(field)
      } else if (value !== '__ALL__') {
        query.where(field, value)
      }
    })

    return await query.limit(Math.min(Math.max(Number(limit) || 1000, 1), 5000))
  }

  async getBankPivotSummary(params: BankPivotSummaryParams): Promise<BankPivotSummaryResult> {
    const caseId = String(params.caseId || '').trim()
    const dataType = String(params.dataType || 'bank').trim()
    if (!caseId) throw new Error('缺少案件ID')
    const typeConfig = await getPivotDataTypeConfig(dataType)
    if (!typeConfig) throw new Error(`未知的数据类型："${dataType}"`)
    const caseKnex = await this.getCaseKnex(caseId)
    return queryBankPivotSummary(caseKnex, typeConfig.table, params)
  }

  async getBankPivotDrilldown(params: BankPivotDrilldownParams): Promise<BankPivotDrilldownResult> {
    const caseId = String(params.caseId || '').trim()
    const dataType = String(params.dataType || 'bank').trim()
    if (!caseId) throw new Error('缺少案件ID')
    const typeConfig = await getPivotDataTypeConfig(dataType)
    if (!typeConfig) throw new Error(`未知的数据类型："${dataType}"`)
    const caseKnex = await this.getCaseKnex(caseId)
    return queryBankPivotDrilldown(caseKnex, typeConfig.table, params)
  }

  async saveConfig(request: SavePivotConfigRequest): Promise<PivotConfigList> {
    return savePivotConfig(request)
  }

  async getDistinctValues(caseId: string, dataType: string, field: string, limit: number = 2000): Promise<any[]> {
    const typeConfig = await getPivotDataTypeConfig(dataType)
    if (!typeConfig) throw new Error(`未知的数据类型："${dataType}"`)

    const allowedFields = getAllowedPivotFieldSet(typeConfig)
    const tableName = typeConfig.table
    const caseKnex = await this.getCaseKnex(caseId)
    await extendAllowedPivotFieldsFromTable(caseKnex, tableName, allowedFields)
    assertAllowedPivotFields([field], allowedFields, '去重字段')

    const rows = await caseKnex(tableName)
      .distinct(field)
      .select(field)
      .whereNotNull(field)
      .whereNot(field, '')
      .limit(Math.min(Math.max(Number(limit) || 2000, 1), 5000))

    return rows.map((row: any) => row[field])
  }

  async getConfigs(caseId: string): Promise<PivotConfigList[]> {
    return listPivotConfigs(caseId)
  }

  async deleteConfig(caseId: string, configId: number | string): Promise<boolean> {
    return deletePivotConfig(caseId, configId)
  }

  async loadConfig(caseId: string, configId: number | string): Promise<PivotConfig | null> {
    return loadPivotConfig(caseId, configId)
  }

  async exportPivotToExcel(filePath: string, result: PivotResult): Promise<boolean> {
    return exportPivotResultToExcel(filePath, result)
  }

  private async getCaseKnex(caseId: string): Promise<any> {
    const { knex } = await getCaseDatabaseInfo(caseId)
    await optimizePivotSqliteConnection(knex)
    return knex
  }

  private getConfiguredFields(fields: Array<{ key: string; label: string; type?: string }>): FieldInfo[] {
    return fields.map((field) => ({
      field: field.key,
      label: field.label,
      type: field.type || 'string',
      distinctCount: 0
    }))
  }

  private shouldUseMaterializedView(
    rawDataCount: number,
    filterCount: number | undefined,
    globalSearch: string | undefined
  ): boolean {
    return rawDataCount > PIVOT_PERFORMANCE_CONFIG.MATERIALIZED_VIEW_THRESHOLD
      && !filterCount
      && !globalSearch?.trim()
  }

  private async tryGenerateFromMaterializedView(
    caseKnex: any,
    caseId: string,
    tableName: string,
    config: PivotConfig,
    groupByFields: string[],
    startTime: number,
    rawDataCount: number,
    taskId?: string
  ): Promise<PivotResult | null> {
    try {
      console.log(`[物化视图] 数据量 ${rawDataCount}，使用预聚合加速`)
      this.updateProgress(taskId, 20, '创建物化视图...')

      const viewName = await this.aggService.createMaterializedView(
        caseKnex,
        caseId,
        tableName,
        {
          dimensions: groupByFields,
          metrics: config.valueFields.map((valueField) => ({
            field: valueField.field,
            aggregation: valueField.aggregation
          })),
          dataType: config.dataType
        }
      )

      this.updateProgress(taskId, 40, '从物化视图查询...')
      const rawData = await this.aggService.queryFromView(caseKnex, viewName)
      this.updateProgress(taskId, 60, '物化视图查询完成')
      return this.processPivotResult(rawData, config, startTime, rawDataCount, taskId)
    } catch (err) {
      console.warn('[物化视图] 创建失败，回退到实时查询', err)
      return null
    }
  }

  private updateProgress(taskId: string | undefined, progress: number, message: string): void {
    if (!taskId) return

    try {
      // 优先走按 taskId 注册的定向回调（pivot:register-progress 时绑定到发起方 webContents），
      // 避免多窗口场景把进度发到错误窗口；未注册时才退回"第一个窗口"的旧行为
      const callback = pivotProgressCallbacks.get(taskId)
      if (callback) {
        callback(progress, message)
        return
      }
      const mainWindow = BrowserWindow.getAllWindows()[0]
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('pivot:progress-update', { taskId, progress, message })
      }
    } catch (err) {
      console.debug('[进度更新失败]:', err)
    }
  }

  private async processPivotResult(
    rawData: any[],
    config: PivotConfig,
    startTime: number,
    rawDataCount: number,
    taskId?: string
  ): Promise<PivotResult> {
    let truncatedFromRows = 0
    if (PIVOT_PERFORMANCE_CONFIG.MAX_RESULT_ROWS > 0 && rawData.length > PIVOT_PERFORMANCE_CONFIG.MAX_RESULT_ROWS * 2) {
      console.warn(`[性能警告] 透视表数据量过大 (${rawData.length} 行)，已自动限制为 ${PIVOT_PERFORMANCE_CONFIG.MAX_RESULT_ROWS} 行`)
      truncatedFromRows = rawData.length
      const firstValueField = config.valueFields[0]
      const sortKey = firstValueField ? getPivotAggregationAlias(firstValueField.field, firstValueField.aggregation) : ''
      rawData.sort((a: any, b: any) => (b[sortKey] || 0) - (a[sortKey] || 0))
      rawData.splice(PIVOT_PERFORMANCE_CONFIG.MAX_RESULT_ROWS)
    }

    this.updateProgress(taskId, 70, '透视转换中...')
    const pivotedData = transformToPivotData(rawData, config)

    this.updateProgress(taskId, 85, '计算小计和总计...')
    const subtotals = calculatePivotSubtotals(pivotedData, config)
    const totalTime = Date.now() - startTime

    this.updateProgress(taskId, 95, '准备返回结果...')
    if (totalTime > 1000) {
      console.log(`[性能] 透视表生成耗时：${totalTime}ms, 原始数据：${rawDataCount}条，结果：${pivotedData.rowHeaders.keys.length}行 x ${pivotedData.colHeaders.keys.length}列`)
    }

    return {
      config,
      ...pivotedData,
      subtotals,
      meta: {
        rowCount: pivotedData.rowHeaders.keys.length,
        colCount: pivotedData.colHeaders.keys.length,
        totalTime,
        rawDataCount,
        // 分组数超过上限时只保留按第一个值字段排序的前 N 组，总计/小计只覆盖这些组（审查报告 M-2）
        ...(truncatedFromRows ? { truncated: true, truncatedFromRows, truncatedToRows: PIVOT_PERFORMANCE_CONFIG.MAX_RESULT_ROWS } : {}),
        // 异步任务的结果会在主进程任务表缓存一段时间，导出时前端可凭 taskId 引用，
        // 避免把整个 PivotResult（大表可达数十 MB）经 IPC 序列化传回主进程
        ...(taskId ? { taskId } : {})
      }
    }
  }

  private createEmptyResult(config: PivotConfig): PivotResult {
    return {
      config,
      rowHeaders: { keys: [], labels: [] },
      colHeaders: { keys: [], labels: [] },
      cells: [],
      meta: {
        rowCount: 0,
        colCount: 0,
        totalTime: 0,
        rawDataCount: 0
      }
    }
  }
}
