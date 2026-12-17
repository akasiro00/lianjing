export const PIVOT_PERFORMANCE_CONFIG = {
  MATERIALIZED_VIEW_THRESHOLD: 10000,
  // 结果行数护栏：超过该值时按首个值字段降序截断，防止高基数分组撑爆内存
  MAX_RESULT_ROWS: 50000
}

export async function optimizePivotSqliteConnection(knex: any): Promise<void> {
  try {
    await knex.raw('PRAGMA journal_mode=WAL')
    await knex.raw('PRAGMA cache_size=-64000')
    await knex.raw('PRAGMA mmap_size=268435456')
    console.debug('[SQLite优化] 已应用 PRAGMA 优化：WAL + 64MB缓存 + 256MB mmap')
  } catch (err) {
    console.debug('[SQLite优化] PRAGMA 设置失败（不影响功能）:', err)
  }
}

export async function ensurePivotIndexes(
  knex: any,
  tableName: string,
  fields: string[]
): Promise<void> {
  try {
    const existingIndexes = await knex.raw(`PRAGMA index_list(${tableName})`)
    const indexNames = new Set(existingIndexes.map((idx: any) => idx.name))

    for (const field of fields) {
      const indexName = `idx_${tableName}_${field}`
      if (indexNames.has(indexName)) continue

      try {
        await knex.schema.table(tableName, (table: any) => {
          table.index([field], indexName)
        })
        console.log(`[索引优化] 已创建索引：${indexName}`)
      } catch (err: any) {
        if (!err.message.includes('already exists')) {
          console.debug(`[索引优化] 跳过字段 ${field}: ${err.message}`)
        }
      }
    }

    if (fields.length >= 2) {
      const compositeIndexName = `idx_${tableName}_pivot_composite`
      if (!indexNames.has(compositeIndexName)) {
        try {
          await knex.schema.table(tableName, (table: any) => {
            table.index(fields.slice(0, 3), compositeIndexName)
          })
          console.log(`[索引优化] 已创建复合索引：${compositeIndexName}`)
        } catch (err: any) {
          console.debug(`[索引优化] 跳过复合索引：${err.message}`)
        }
      }
    }
  } catch (err) {
    console.debug('[索引优化] 跳过索引创建:', err)
  }
}
