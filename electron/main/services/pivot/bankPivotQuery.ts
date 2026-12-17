import type { Knex } from 'knex'

import type {
  BankPivotDetailStats,
  BankPivotDrilldownParams,
  BankPivotDrilldownResult,
  BankPivotSummaryParams,
  BankPivotSummaryResult,
  BankPivotSummaryRow,
  PivotFilterField,
} from '../../types/pivot'
import { quoteSqlIdentifier } from '../data-schema/sqlIdentifier'
import { parseSearchTerms } from '../data-query/queryGuardrails'

const EMPTY_LABEL = '(空白)'
const SUMMARY_PAGE_SIZE = 100
const MAX_SUMMARY_PAGE_SIZE = 500
const DETAIL_PAGE_SIZE = 100
const MAX_DETAIL_PAGE_SIZE = 500
const MONETARY_BUCKET_STEPS: Record<string, number> = {
  amount__thousand: 1_000,
  amount__ten_thousand: 10_000,
  amount__hundred_thousand: 100_000,
  amount__million: 1_000_000,
  amount__ten_million: 10_000_000,
  balance__thousand: 1_000,
  balance__ten_thousand: 10_000,
  balance__hundred_thousand: 100_000,
  balance__million: 1_000_000,
  balance__ten_million: 10_000_000,
}

type GroupExpression = {
  keySql: string
  sortSql: string
  virtualKind?: 'year' | 'month' | 'day' | 'amount'
  bucketField?: string
}

function positiveInt(value: unknown, fallback: number, max: number): number {
  const parsed = Math.floor(Number(value))
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback
}

function quote(field: string): string {
  return quoteSqlIdentifier(field, '统计字段')
}

function textExpression(fields: string[], available: Set<string>, fallback = "''"): string {
  const usable = Array.from(new Set(fields.filter(field => available.has(field))))
  if (!usable.length) return fallback
  return `COALESCE(${usable.map(field => `NULLIF(TRIM(CAST(${quote(field)} AS TEXT)), '')`).join(', ')}, ${fallback})`
}

function numericExpression(field: string, available: Set<string>, absolute = false): string {
  if (!available.has(field)) return '0'
  const expression = `CAST(COALESCE(${quote(field)}, 0) AS REAL)`
  return absolute ? `ABS(${expression})` : expression
}

function normalizedDirectionExpression(available: Set<string>): string {
  const fields = ['debit_credit_flag', 'direction', 'transaction_type'].filter(field => available.has(field))
  if (!fields.length) return "''"
  return `LOWER(COALESCE(${fields.map(field => `NULLIF(${quote(field)}, '')`).join(', ')}, ''))`
}

function incomeExpression(available: Set<string>, signedAmountSql: string): string {
  const direction = normalizedDirectionExpression(available)
  const exactIncome = "'收入','入','进','贷','c','cr','credit'"
  const exactExpense = "'支出','出','借','d','dr','debit'"
  return `(CASE
    WHEN ${direction} IN (${exactIncome})
      OR ${direction} LIKE '%收入%' OR ${direction} LIKE '%转入%'
      OR ${direction} LIKE '%收款%' OR ${direction} LIKE '%入账%'
      OR ${direction} LIKE '%贷方%' OR ${direction} LIKE '%credit%' THEN 1
    WHEN ${direction} IN (${exactExpense})
      OR ${direction} LIKE '%支出%' OR ${direction} LIKE '%转出%'
      OR ${direction} LIKE '%付款%' OR ${direction} LIKE '%出账%'
      OR ${direction} LIKE '%借方%' OR ${direction} LIKE '%debit%' THEN 0
    WHEN ${signedAmountSql} > 0 THEN 1
    ELSE 0 END)`
}

function resolveGroupExpression(groupField: string, available: Set<string>): GroupExpression {
  const timeSql = textExpression(['transaction_time', 'trade_time', 'trans_date', 'date'], available)
  if (groupField.startsWith('transaction_time__')) {
    const granularity = groupField.slice('transaction_time__'.length)
    const format = granularity === 'year' ? '%Y' : granularity === 'month' ? '%m' : '%d'
    const kind = granularity === 'year' ? 'year' : granularity === 'month' ? 'month' : 'day'
    const valueSql = `CAST(strftime('${format}', ${timeSql}) AS INTEGER)`
    return {
      keySql: `COALESCE(${valueSql}, -1)`,
      sortSql: `COALESCE(${valueSql}, 2147483647)`,
      virtualKind: kind,
    }
  }

  const bucketStep = MONETARY_BUCKET_STEPS[groupField]
  if (bucketStep) {
    const sourceField = groupField.split('__')[0]
    const amountSql = numericExpression(sourceField, available, true)
    const bucketSql = `MIN(9, CAST((${amountSql}) / ${bucketStep} AS INTEGER))`
    return { keySql: bucketSql, sortSql: bucketSql, virtualKind: 'amount', bucketField: groupField }
  }

  if (!available.has(groupField)) throw new Error(`不支持的统计字段: ${groupField}`)

  let valueSql: string
  if (groupField === 'opponent_name' || groupField === 'counterparty_name') {
    valueSql = textExpression(['opponent_name', 'counterparty_name', 'opponent_account', 'opponent_card_number'], available, `'${EMPTY_LABEL}'`)
  } else if (groupField === 'account_name') {
    valueSql = textExpression(['account_name', 'card_number', 'account'], available, `'${EMPTY_LABEL}'`)
  } else if (groupField === 'card_number' || groupField === 'account') {
    valueSql = textExpression([groupField, 'account_name', 'opponent_name', 'opponent_account'], available, `'${EMPTY_LABEL}'`)
  } else if (groupField.includes('opponent') || groupField.includes('counterparty')) {
    valueSql = textExpression([groupField, 'opponent_name', 'opponent_account', 'opponent_card_number'], available, `'${EMPTY_LABEL}'`)
  } else if (groupField === 'amount' || groupField === 'balance') {
    valueSql = `printf('%.2f', ${numericExpression(groupField, available)})`
  } else {
    valueSql = textExpression([groupField], available, `'${EMPTY_LABEL}'`)
  }
  return {
    keySql: valueSql,
    sortSql: `(CASE WHEN ${valueSql} = '${EMPTY_LABEL}' THEN 2147483647 ELSE 0 END)`,
  }
}

function applyWhereInChunks(query: Knex.QueryBuilder, field: string, values: unknown[]): void {
  const chunks: any[][] = []
  for (let index = 0; index < values.length; index += 500) chunks.push(values.slice(index, index + 500))
  query.where(builder => {
    chunks.forEach((chunk, index) => {
      if (index === 0) (builder as any).whereIn(field, chunk)
      else (builder as any).orWhereIn(field, chunk)
    })
  })
}

function applyFilterFields(
  query: Knex.QueryBuilder,
  filterFields: PivotFilterField[] | undefined,
  available: Set<string>,
): void {
  filterFields?.forEach(({ field, values, operator = 'in' }) => {
    if (!available.has(field)) throw new Error(`不支持的筛选字段: ${field}`)
    const cleanValues = Array.isArray(values) ? values.filter(value => value !== undefined && value !== null) : []
    if (!cleanValues.length) return
    if (operator === 'in') applyWhereInChunks(query, field, cleanValues)
    else if (operator === 'not_in') query.whereNotIn(field, cleanValues)
    else if (operator === 'equals') query.where(field, cleanValues[0])
    else if (operator === 'not_equals') query.whereNot(field, cleanValues[0])
  })
}

function applyGlobalSearch(query: Knex.QueryBuilder, globalSearch: string | undefined, available: Set<string>): void {
  const keywords = parseSearchTerms(globalSearch)
  if (!keywords.length) return
  const searchable = Array.from(available)
    .filter(field => !['id', 'row_hash', 'created_at', 'updated_at'].includes(field))
    .slice(0, 24)
  keywords.forEach(keyword => {
    query.where(builder => {
      searchable.forEach((field, index) => {
        if (index === 0) builder.where(field, 'like', `%${keyword}%`)
        else builder.orWhere(field, 'like', `%${keyword}%`)
      })
    })
  })
}

function createScopedQuery(
  caseKnex: Knex,
  tableName: string,
  params: { filterFields?: PivotFilterField[]; globalSearch?: string },
  available: Set<string>,
): Knex.QueryBuilder {
  const query = caseKnex(tableName)
  applyFilterFields(query, params.filterFields, available)
  applyGlobalSearch(query, params.globalSearch, available)
  return query
}

function countValue(row: any): number {
  return Number(row?.count ?? row?.['count(*)'] ?? 0) || 0
}

function amountBucketLabel(field: string, index: number): string {
  const step = MONETARY_BUCKET_STEPS[field]
  if (!step || index < 0) return EMPTY_LABEL
  const normalizedIndex = Math.min(9, Math.floor(index))
  const start = normalizedIndex * step
  const format = (value: number) => Number(value || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 })
  if (normalizedIndex === 9) return `${format(start)}以上`
  const end = (normalizedIndex + 1) * step - 1
  return `${format(start)}-${format(end)}`
}

function groupLabel(expression: GroupExpression, key: string | number): string {
  const numericKey = Number(key)
  if ((key === -1 || key === '-1') && expression.virtualKind) return EMPTY_LABEL
  if (expression.virtualKind === 'year') return `${numericKey}年`
  if (expression.virtualKind === 'month') return `${numericKey}月`
  if (expression.virtualKind === 'day') return `${numericKey}日`
  if (expression.virtualKind === 'amount') return amountBucketLabel(expression.bucketField!, numericKey)
  return String(key || EMPTY_LABEL)
}

function normalizeSummaryRow(row: any, groupField: string, expression: GroupExpression): BankPivotSummaryRow {
  const groupKey = row.groupKey as string | number
  const inAmount = Number(row.inAmount || 0)
  const totalAmount = Number(row.totalAmount || 0)
  const totalCount = Number(row.totalCount || 0)
  const inCount = Number(row.inCount || 0)
  const outAmount = Math.max(0, totalAmount - inAmount)
  return {
    id: `${groupField}::${String(groupKey)}`,
    groupKey,
    groupLabel: groupLabel(expression, groupKey),
    sortValue: Number(row.sortValue ?? 0),
    totalCount,
    totalAmount,
    inCount,
    inAmount,
    outCount: Math.max(0, totalCount - inCount),
    outAmount,
    netInAmount: inAmount - outAmount,
    firstTransactionTime: String(row.firstTransactionTime || ''),
    lastTransactionTime: String(row.lastTransactionTime || ''),
    rowIds: [],
  }
}

function summarySeedRows(groupField: string, expression: GroupExpression): BankPivotSummaryRow[] {
  let keys: number[] = []
  if (expression.virtualKind === 'month') keys = Array.from({ length: 12 }, (_, index) => index + 1)
  else if (expression.virtualKind === 'day') keys = Array.from({ length: 31 }, (_, index) => index + 1)
  else if (expression.virtualKind === 'amount') keys = Array.from({ length: 10 }, (_, index) => index)
  return keys.map(key => normalizeSummaryRow({ groupKey: key, sortValue: key }, groupField, expression))
}

function sortSummaryRows(
  rows: BankPivotSummaryRow[],
  groupField: string,
  sortBy?: keyof BankPivotSummaryRow,
  sortOrder?: 'asc' | 'desc',
): void {
  const defaultBucketSort = groupField.startsWith('transaction_time__') || Boolean(MONETARY_BUCKET_STEPS[groupField])
  const key = sortBy || (defaultBucketSort ? 'sortValue' : 'totalAmount')
  const direction = (sortOrder || (key === 'sortValue' ? 'asc' : 'desc')) === 'asc' ? 1 : -1
  rows.sort((left, right) => {
    const a = left[key]
    const b = right[key]
    if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction || left.id.localeCompare(right.id)
    return String(a ?? '').localeCompare(String(b ?? ''), 'zh-CN', { numeric: true }) * direction
  })
}

async function availableFields(caseKnex: Knex, tableName: string): Promise<Set<string>> {
  return new Set(Object.keys(await caseKnex(tableName).columnInfo()))
}

export async function queryBankPivotSummary(
  caseKnex: Knex,
  tableName: string,
  params: BankPivotSummaryParams,
): Promise<BankPivotSummaryResult> {
  const available = await availableFields(caseKnex, tableName)
  const expression = resolveGroupExpression(params.groupField, available)
  const amountSql = numericExpression('amount', available, true)
  const signedAmountSql = numericExpression('amount', available)
  const incomeSql = incomeExpression(available, signedAmountSql)
  const transactionTimeSql = textExpression(['transaction_time', 'trade_time', 'trans_date', 'date'], available)
  const baseQuery = createScopedQuery(caseKnex, tableName, params, available)
  const groupedQuery = baseQuery.clone()
    .select(caseKnex.raw(`${expression.keySql} AS groupKey`))
    .select(caseKnex.raw(`${expression.sortSql} AS sortValue`))
    .select(caseKnex.raw('COUNT(*) AS totalCount'))
    .select(caseKnex.raw(`SUM(${amountSql}) AS totalAmount`))
    .select(caseKnex.raw(`SUM(CASE WHEN ${incomeSql} = 1 THEN 1 ELSE 0 END) AS inCount`))
    .select(caseKnex.raw(`SUM(CASE WHEN ${incomeSql} = 1 THEN ${amountSql} ELSE 0 END) AS inAmount`))
    .select(caseKnex.raw(`MIN(NULLIF(${transactionTimeSql}, '')) AS firstTransactionTime`))
    .select(caseKnex.raw(`MAX(NULLIF(${transactionTimeSql}, '')) AS lastTransactionTime`))
    .select(caseKnex.raw('SUM(COUNT(*)) OVER () AS scopeTotalRows'))
    .select(caseKnex.raw('COUNT(*) OVER () AS scopeTotalGroups'))
    .groupByRaw(expression.keySql)

  const page = positiveInt(params.page, 1, Number.MAX_SAFE_INTEGER)
  const pageSize = positiveInt(params.pageSize, SUMMARY_PAGE_SIZE, MAX_SUMMARY_PAGE_SIZE)

  if (expression.virtualKind) {
    const rawRows = await groupedQuery
    const rowMap = new Map(summarySeedRows(params.groupField, expression).map(row => [String(row.groupKey), row]))
    rawRows.forEach((rawRow: any) => {
      const row = normalizeSummaryRow(rawRow, params.groupField, expression)
      rowMap.set(String(row.groupKey), row)
    })
    const rows = Array.from(rowMap.values())
    sortSummaryRows(rows, params.groupField, params.sortBy, params.sortOrder)
    const pageRows = rows.slice((page - 1) * pageSize, page * pageSize)
    return {
      rows: pageRows,
      totalRows: Number(rawRows[0]?.scopeTotalRows || 0),
      totalGroups: rows.length,
      page,
      pageSize,
      totalPages: Math.ceil(rows.length / pageSize),
    }
  }

  const sortAliases = new Set([
    'groupKey', 'sortValue', 'totalCount', 'totalAmount', 'inCount', 'inAmount',
    'firstTransactionTime', 'lastTransactionTime',
  ])
  const requestedSort = String(params.sortBy || 'totalAmount')
  const sortBy = requestedSort === 'groupLabel' ? 'groupKey' : requestedSort
  const safeSortBy = sortAliases.has(sortBy) ? sortBy : 'totalAmount'
  const defaultSortOrder = safeSortBy === 'sortValue' ? 'asc' : 'desc'
  const sortOrder = params.sortOrder === 'asc' || params.sortOrder === 'desc'
    ? params.sortOrder
    : defaultSortOrder
  const pageQuery = groupedQuery.clone()
  if (requestedSort === 'outCount') {
    pageQuery.orderByRaw(`(COUNT(*) - SUM(CASE WHEN ${incomeSql} = 1 THEN 1 ELSE 0 END)) ${sortOrder}`)
  } else if (requestedSort === 'outAmount') {
    pageQuery.orderByRaw(`(SUM(${amountSql}) - SUM(CASE WHEN ${incomeSql} = 1 THEN ${amountSql} ELSE 0 END)) ${sortOrder}`)
  } else if (requestedSort === 'netInAmount') {
    pageQuery.orderByRaw(`(2 * SUM(CASE WHEN ${incomeSql} = 1 THEN ${amountSql} ELSE 0 END) - SUM(${amountSql})) ${sortOrder}`)
  } else {
    pageQuery.orderBy(safeSortBy, sortOrder)
  }
  const rawRows = await pageQuery
    .orderBy('groupKey', 'asc')
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  const totalGroups = Number(rawRows[0]?.scopeTotalGroups || 0)
  return {
    rows: rawRows.map((row: any) => normalizeSummaryRow(row, params.groupField, expression)),
    totalRows: Number(rawRows[0]?.scopeTotalRows || 0),
    totalGroups,
    page,
    pageSize,
    totalPages: Math.ceil(totalGroups / pageSize),
  }
}

/**
 * 对钻取命中的全集做 SQL 聚合统计（跨页口径）。
 * 前端脚注若只统计当前页数据，明细上千条时"交易总额/净转入"会严重失真。
 */
async function computeDrilldownStats(
  caseKnex: Knex,
  query: Knex.QueryBuilder,
  available: Set<string>,
  total: number,
): Promise<BankPivotDetailStats> {
  const signedAmount = numericExpression('amount', available)
  const absAmount = numericExpression('amount', available, true)
  const income = incomeExpression(available, signedAmount)
  const timeSql = textExpression(['transaction_time', 'trade_time', 'trans_date', 'date'], available)
  const statsRow = await query.clone()
    .select(
      caseKnex.raw(`COALESCE(SUM(${absAmount}), 0) AS total_amount`),
      caseKnex.raw(`COALESCE(SUM(CASE WHEN ${income} = 1 THEN ${absAmount} ELSE 0 END), 0) AS in_amount`),
      caseKnex.raw(`MIN(${timeSql}) AS start_time`),
      caseKnex.raw(`MAX(${timeSql}) AS end_time`),
    )
    .first() as Record<string, unknown> | undefined

  let balance = 0
  let hasBalance = false
  if (available.has('balance')) {
    // 每卡取时间最新的一条余额后求和，与前端逐行统计的口径一致
    const cardKey = textExpression(['card_number', 'account'], available, `'__unknown__'`)
    const ranked = query.clone()
      .select(
        caseKnex.raw(`CAST(${quote('balance')} AS REAL) AS bal`),
        caseKnex.raw(
          `ROW_NUMBER() OVER (PARTITION BY ${cardKey} ORDER BY ${timeSql} DESC, ${quote('id')} DESC) AS rn`,
        ),
      )
      .whereRaw(`NULLIF(TRIM(CAST(${quote('balance')} AS TEXT)), '') IS NOT NULL`)
    const balanceRow = await caseKnex
      .from(ranked.as('ranked_balances'))
      .where('rn', 1)
      .select(
        caseKnex.raw('COALESCE(SUM(bal), 0) AS balance_sum'),
        caseKnex.raw('COUNT(*) AS card_count'),
      )
      .first() as Record<string, unknown> | undefined
    balance = Number(balanceRow?.balance_sum || 0)
    hasBalance = Number(balanceRow?.card_count || 0) > 0
  }

  const totalAmount = Number(statsRow?.total_amount || 0)
  const inAmount = Number(statsRow?.in_amount || 0)
  const outAmount = totalAmount - inAmount
  return {
    count: total,
    totalAmount,
    inAmount,
    outAmount,
    netInAmount: inAmount - outAmount,
    balance,
    hasBalance,
    startTime: String(statsRow?.start_time || ''),
    endTime: String(statsRow?.end_time || ''),
  }
}

export async function queryBankPivotDrilldown(
  caseKnex: Knex,
  tableName: string,
  params: BankPivotDrilldownParams,
): Promise<BankPivotDrilldownResult> {
  const available = await availableFields(caseKnex, tableName)
  const expression = resolveGroupExpression(params.groupField, available)
  const groupKeys = Array.from(new Set((params.groupKeys || []).map(value => {
    if (!expression.virtualKind) return String(value)
    const numericValue = Number(value)
    return Number.isFinite(numericValue) ? numericValue : null
  }).filter((value): value is string | number => value !== null)))
  const page = positiveInt(params.page, 1, Number.MAX_SAFE_INTEGER)
  const pageSize = positiveInt(params.pageSize, DETAIL_PAGE_SIZE, MAX_DETAIL_PAGE_SIZE)
  if (!groupKeys.length) return { data: [], total: 0, page, pageSize, totalPages: 0 }

  const query = createScopedQuery(caseKnex, tableName, params, available)
  const placeholders = groupKeys.map(() => '?').join(', ')
  query.whereRaw(`${expression.keySql} IN (${placeholders})`, groupKeys)
  const totalRow = await query.clone().count({ count: '*' }).first()
  const total = countValue(totalRow)
  const orderBy = params.orderBy && available.has(params.orderBy)
    ? params.orderBy
    : available.has('transaction_time') ? 'transaction_time' : 'id'
  const data = await query.clone()
    .orderBy(orderBy, params.orderDir === 'asc' ? 'asc' : 'desc')
    .orderBy('id', 'desc')
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  const stats = await computeDrilldownStats(caseKnex, query, available, total)
  return { data, total, page, pageSize, totalPages: Math.ceil(total / pageSize), stats }
}
