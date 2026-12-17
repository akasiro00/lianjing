/**
 * @file PivotAggregationService.ts
 * @description 数据透视表预聚合服务 - 用于百万级数据性能优化
 * @date 2026-04-01
 */

import { injectable } from 'inversify'
import { getMainKnex } from '../database/knex'
import * as crypto from 'crypto'

/**
 * 预聚合配置
 */
interface AggregationConfig {
  // 聚合维度（行字段 + 列字段）
  dimensions: string[]
  // 聚合指标
  metrics: Array<{
    field: string
    aggregation: string
  }>
  // 数据类型
  dataType: string
}

/**
 * 物化视图元数据
 */
interface MaterializedViewMeta {
  viewName: string
  configHash: string
  createdAt: string
  rowCount: number
  dataType: string
  dimensions: string[]
}

/**
 * 数据透视表预聚合服务
 * 
 * 核心思路：
 * 1. 预先计算常用维度的聚合结果，存储在物化视图中
 * 2. 查询时直接从物化视图读取，避免实时聚合计算
 * 3. 数据变更时增量更新物化视图
 */
@injectable()
export class PivotAggregationService {
  
  /**
   * 生成配置哈希（用于缓存键）
   */
  private generateConfigHash(config: AggregationConfig): string {
    // 不能用 JSON.stringify(config, Object.keys(config).sort())：第二个参数是键白名单，会把 metrics 里的
    // field/aggregation 全部去掉，于是不同的值字段、聚合方式命中同一张物化视图，返回错误结果
    const normalized = {
      dataType: config.dataType,
      dimensions: [...config.dimensions],
      metrics: config.metrics.map(metric => ({ field: metric.field, aggregation: String(metric.aggregation).toUpperCase() })),
    }
    return crypto.createHash('md5').update(JSON.stringify(normalized)).digest('hex')
  }

  /**
   * 源表数据指纹：行数 + 最大 id + 最大 row_hash。导入、删除、清空都会改变它。
   * 拼进视图名，数据变了就自然换一张新视图，不会继续读旧的预聚合结果（审查报告 M-3）。
   */
  private async getDataFingerprint(caseKnex: any, tableName: string): Promise<string> {
    const columns = await caseKnex(tableName).columnInfo()
    const selects = ['COUNT(*) AS n']
    if (columns.id) selects.push('MAX("id") AS max_id')
    if (columns.row_hash) selects.push('MAX("row_hash") AS max_hash')
    const [row] = await caseKnex.raw(`SELECT ${selects.join(', ')} FROM "${tableName.replace(/"/g, '""')}"`)
    return crypto.createHash('md5').update(JSON.stringify(row || {})).digest('hex')
  }

  /**
   * 获取物化视图名称
   */
  private getViewName(caseId: string, configHash: string): string {
    // SQLite 表名限制，使用短哈希
    const shortHash = configHash.substring(0, 8)
    return `pivot_agg_${caseId}_${shortHash}`
  }

  /**
   * 检查物化视图是否存在
   */
  async viewExists(knex: any, viewName: string): Promise<boolean> {
    const result = await knex('sqlite_master')
      .where({ type: 'table', name: viewName })
      .first()
    return !!result
  }

  /**
   * 创建物化视图（预聚合表）
   */
  async createMaterializedView(
    caseKnex: any,
    caseId: string,
    tableName: string,
    config: AggregationConfig
  ): Promise<string> {
    const configHash = this.generateConfigHash(config)
    const dataFingerprint = await this.getDataFingerprint(caseKnex, tableName)
    const viewName = this.getViewName(caseId, crypto.createHash('md5').update(`${configHash}|${dataFingerprint}`).digest('hex'))

    // 检查是否已存在（视图名含数据指纹，存在即说明数据未变）
    const exists = await this.viewExists(caseKnex, viewName)
    if (exists) {
      console.log(`[预聚合] 物化视图已存在：${viewName}`)
      return viewName
    }
    // 同一配置的旧视图（数据已变）不再使用，删掉避免占空间
    await this.dropStaleViews(caseKnex, caseId, configHash)

    // 构建聚合查询。列名与实时路径（PivotTableService）一致：agg_<字段>_<聚合>、AVG 的非空计数 __cnt、
    // 每组记录数 agg__rows，否则 pivotResultBuilder 拿不到计数，AVG 小计退化成"平均值的平均"
    const q = (identifier: string) => `"${String(identifier).replace(/"/g, '""')}"`
    const dimensionFields = config.dimensions.map(q).join(', ')
    const metricColumns = new Set<string>()
    const metricExpressions: string[] = []
    for (const m of config.metrics) {
      const aggregation = String(m.aggregation).toUpperCase()
      const alias = `agg_${m.field}_${aggregation.toLowerCase()}`
      if (!metricColumns.has(alias)) {
        metricColumns.add(alias)
        metricExpressions.push(`${this.getSqlFunc(aggregation)}(${q(m.field)}) AS ${q(alias)}`)
      }
      if (aggregation === 'AVG' && !metricColumns.has(`${alias}__cnt`)) {
        metricColumns.add(`${alias}__cnt`)
        metricExpressions.push(`COUNT(${q(m.field)}) AS ${q(`${alias}__cnt`)}`)
      }
    }

    // 创建物化视图表
    await caseKnex.raw(`
      CREATE TABLE ${q(viewName)} AS
      SELECT
        ${dimensionFields},
        ${metricExpressions.join(', ')},
        COUNT(*) AS ${q('agg__rows')}
      FROM ${q(tableName)}
      GROUP BY ${dimensionFields}
    `)

    // 创建索引加速查询
    await caseKnex.schema.table(viewName, (table: any) => {
      table.index(config.dimensions.slice(0, 3), `${viewName}_idx_dims`)
    })

    // 记录元数据
    await this.saveViewMeta(caseKnex, {
      viewName,
      configHash,
      createdAt: new Date().toISOString(),
      rowCount: await this.getViewRowCount(caseKnex, viewName),
      dataType: config.dataType,
      dimensions: config.dimensions
    })

    console.log(`[预聚合] 创建物化视图：${viewName}`)
    return viewName
  }

  /**
   * 获取 SQL 聚合函数
   */
  private getSqlFunc(aggregation: string): string {
    const funcMap: Record<string, string> = {
      'SUM': 'SUM',
      'COUNT': 'COUNT',
      'AVG': 'AVG',
      'MAX': 'MAX',
      'MIN': 'MIN'
    }
    return funcMap[aggregation.toUpperCase()] || 'SUM'
  }

  /**
   * 获取物化视图行数
   */
  private async getViewRowCount(knex: any, viewName: string): Promise<number> {
    const result = await knex(viewName).count('* as count').first() as any
    return result?.count || 0
  }

  /**
   * 保存物化视图元数据
   */
  private async saveViewMeta(knex: any, meta: MaterializedViewMeta): Promise<void> {
    const tableName = 'pivot_aggregation_meta'
    
    // 确保元数据表存在
    const exists = await knex.schema.hasTable(tableName)
    if (!exists) {
      await knex.schema.createTable(tableName, (table: any) => {
        table.string('view_name').primary()
        table.string('config_hash').notNullable()
        table.timestamp('created_at').defaultTo(knex.fn.now())
        table.integer('row_count')
        table.string('data_type')
        table.json('dimensions')
      })
    }

    await knex(tableName).insert({
      view_name: meta.viewName,
      config_hash: meta.configHash,
      created_at: meta.createdAt,
      row_count: meta.rowCount,
      data_type: meta.dataType,
      dimensions: JSON.stringify(meta.dimensions)
    })
  }

  /**
   * 获取物化视图元数据
   */
  async getViewMeta(knex: any, viewName: string): Promise<MaterializedViewMeta | null> {
    const tableName = 'pivot_aggregation_meta'
    const exists = await knex.schema.hasTable(tableName)
    if (!exists) return null

    const meta = await knex(tableName).where({ view_name: viewName }).first()
    if (!meta) return null

    return {
      ...meta,
      dimensions: typeof meta.dimensions === 'string' 
        ? JSON.parse(meta.dimensions) 
        : meta.dimensions
    }
  }

  /**
   * 从物化视图查询数据
   */
  async queryFromView(
    caseKnex: any,
    viewName: string,
    filters?: Record<string, any>
  ): Promise<any[]> {
    let query = caseKnex(viewName)
    
    if (filters) {
      Object.entries(filters).forEach(([field, value]) => {
        if (Array.isArray(value)) {
          query = query.whereIn(field, value)
        } else {
          query = query.where(field, value)
        }
      })
    }

    return await query
  }

  /**
   * 增量更新物化视图
   * 当源数据变更时，更新对应的聚合结果
   */
  async incrementalUpdate(
    caseKnex: any,
    viewName: string,
    config: AggregationConfig,
    changedRecords: any[],
    operation: 'insert' | 'update' | 'delete'
  ): Promise<void> {
    // 按维度分组变更的数据
    const groupedChanges = new Map<string, any[]>()
    
    changedRecords.forEach(record => {
      const key = config.dimensions.map(d => record[d]).join('||')
      if (!groupedChanges.has(key)) {
        groupedChanges.set(key, [])
      }
      groupedChanges.get(key)!.push(record)
    })

    // 批量更新
    for (const [key, records] of groupedChanges.entries()) {
      const dimensionValues = key.split('||')
      const whereClause: Record<string, any> = {}
      config.dimensions.forEach((dim, idx) => {
        whereClause[dim] = dimensionValues[idx]
      })

      if (operation === 'delete') {
        // 删除操作：重新计算该维度的聚合
        await this.recalculateDimension(caseKnex, viewName, config, whereClause)
      } else {
        // 插入/更新：重新计算该维度的聚合
        await this.recalculateDimension(caseKnex, viewName, config, whereClause)
      }
    }
  }

  /**
   * 重新计算某个维度的聚合
   */
  private async recalculateDimension(
    caseKnex: any,
    viewName: string,
    config: AggregationConfig,
    whereClause: Record<string, any>
  ): Promise<void> {
    // 从源表重新计算该维度的聚合
    // 这里需要根据实际的源表名和配置来构建查询
    // 简化实现：删除旧记录，插入新计算的结果
    await caseKnex(viewName).where(whereClause).del()
    
    // TODO: 从源表重新插入聚合结果
    // 这需要知道源表名，可以通过 config.dataType 获取
  }

  /** 删除同一配置、但基于旧数据生成的物化视图 */
  private async dropStaleViews(caseKnex: any, caseId: string, configHash: string): Promise<void> {
    const tableName = 'pivot_aggregation_meta'
    if (!(await caseKnex.schema.hasTable(tableName))) return
    const stale = await caseKnex(tableName)
      .where({ config_hash: configHash })
      .andWhere('view_name', 'like', `pivot_agg_${caseId}_%`)
      .select('view_name')
    for (const { view_name } of stale) {
      await caseKnex.schema.dropTableIfExists(view_name)
      await caseKnex(tableName).where({ view_name }).del()
      console.log(`[预聚合] 数据已变更，删除旧视图：${view_name}`)
    }
  }

  /**
   * 清理过期的物化视图
   */
  async cleanup(caseKnex: any, caseId: string, maxAge: number = 7 * 24 * 60 * 60 * 1000): Promise<void> {
    const tableName = 'pivot_aggregation_meta'
    const exists = await caseKnex.schema.hasTable(tableName)
    if (!exists) return

    const cutoffTime = new Date(Date.now() - maxAge)
    const expiredViews = await caseKnex(tableName)
      .where('created_at', '<', cutoffTime.toISOString())
      .andWhere('view_name', 'like', `pivot_agg_${caseId}_%`)
      .select('view_name')

    for (const { view_name } of expiredViews) {
      await caseKnex.schema.dropTableIfExists(view_name)
      await caseKnex(tableName).where({ view_name }).del()
      console.log(`[预聚合] 清理过期视图：${view_name}`)
    }
  }

  /**
   * 获取所有物化视图统计信息
   */
  async getStats(caseKnex: any, caseId?: string): Promise<any[]> {
    const tableName = 'pivot_aggregation_meta'
    const exists = await caseKnex.schema.hasTable(tableName)
    if (!exists) return []

    let query = caseKnex(tableName)
    if (caseId) {
      query = query.where('view_name', 'like', `pivot_agg_${caseId}_%`)
    }

    return await query.orderBy('created_at', 'desc')
  }
}
