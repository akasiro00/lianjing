/**
 * @file DataQuery.ts
 * @description 数据查询服务，处理数据的检索、分页、过滤和排序
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import * as logger from '../utils/logger';
import {
    DEFAULT_BANK_SUMMARY_PAGE_SIZE,
    DEFAULT_QUERY_PAGE_SIZE,
    MAX_BANK_SUMMARY_PAGE_SIZE,
    MAX_QUERY_PAGE_SIZE,
    NON_SEARCHABLE_SYSTEM_FIELDS,
    createAllowedFieldSet,
    isAllowedField,
    limitLikeFallbackFields,
    normalizePagination,
    parseSearchTerms
} from './data-query/queryGuardrails';
import { getDataSchemaService } from './data-schema/dataSchemaAccessor';
import { quoteSqlIdentifier } from './data-schema/sqlIdentifier';
import { decorateSourceLocation } from './processors/rowProvenance';

export interface QueryOptions {
    dataType: string;
    page?: number;
    pageSize?: number;
    filters?: Record<string, string | string[]>;
    globalSearch?: string;
    orderBy?: string;
    orderDir?: 'asc' | 'desc';
    locateId?: string | number;
}

export interface QueryResult {
    data: any[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface BankCardSummaryOptions {
    dataType?: string;
    page?: number;
    pageSize?: number;
    filters?: Record<string, string | string[]>;
    globalSearch?: string;
    orderBy?: string;
    orderDir?: 'asc' | 'desc';
}

export interface BankCardSummaryResult {
    data: any[];
    total: number;
    totalTransactions: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

/**
 * DataQuery - 处理数据检索操作
 */
export default class DataQuery {
    private static quoteIdentifier(field: string): string {
        return quoteSqlIdentifier(field, '字段名');
    }

    private static allowedFields(candidates: string[], allowedFields: Set<string>): string[] {
        return candidates.filter(field => isAllowedField(field, allowedFields));
    }

    private static filterValues(value: string | string[] | undefined): string[] {
        const values = Array.isArray(value) ? value : value ? [value] : [];
        return Array.from(new Set(values.map(item => String(item || '').trim()).filter(Boolean)));
    }

    private static countValue(row: any): number {
        return Number(row?.count ?? row?.recordCount ?? row?.['count(*)'] ?? 0) || 0;
    }

    /**
     * 带分页和过滤的数据查询
     */
    static async queryData(caseKnex: Knex, options: QueryOptions): Promise<QueryResult> {
        const { dataType, filters = {}, globalSearch, orderBy, orderDir, locateId } = options;
        const pagination = normalizePagination(
            options.page,
            options.pageSize,
            DEFAULT_QUERY_PAGE_SIZE,
            MAX_QUERY_PAGE_SIZE
        );
        const dataSchema = getDataSchemaService();
        const tableName = await dataSchema.getTableName(dataType);

        // 确保表存在以防止 SQLITE_ERROR
        await dataSchema.ensureTableExists(caseKnex, tableName, dataType);

        let query = caseKnex(tableName);
        const schemaFields = await dataSchema.getSchemaFields(dataType);
        const allowedFields = createAllowedFieldSet(schemaFields);

        // 应用过滤器
        Object.entries(filters).forEach(([key, value]) => {
            if (!isAllowedField(key, allowedFields)) {
                logger.warn(`[DataQuery] Ignored invalid filter field: ${key}`);
                return;
            }
            if (value && value.length > 0) {
                if (Array.isArray(value)) {
                    query = query.whereIn(key, value);
                } else {
                    query = query.where(key, 'like', `%${value}%`);
                }
            }
        });

        // 应用全局搜索和列搜索
        if (globalSearch && globalSearch.trim()) {
            // Parsed terms
            const rawTerms = parseSearchTerms(globalSearch);
            const globalKeywords: string[] = [];
            const columnFilters: { key: string, value: string }[] = [];

            for (const term of rawTerms) {
                // 检查 field:value 语法 (支持中文冒号 '：')
                const separatorIndex = term.indexOf(':') > -1 ? term.indexOf(':') : term.indexOf('：');

                if (separatorIndex > 0) {
                    const fieldLabel = term.substring(0, separatorIndex);
                    const value = term.substring(separatorIndex + 1);

                    // 将字段标签解析为列键
                    // 检查 key, label, 和 aliases
                    const field = schemaFields.find(f =>
                        f.key === fieldLabel ||
                        f.label === fieldLabel ||
                        (f.aliases && f.aliases.includes(fieldLabel))
                    );

                    if (field && value && isAllowedField(field.key, allowedFields)) {
                        columnFilters.push({ key: field.key, value });
                        continue; // 作为列过滤器使用
                    }
                }

                // 如果不是有效的列过滤器，则视为全局关键字
                globalKeywords.push(term);
            }

            // 1. 应用列过滤器 (AND 逻辑)
            columnFilters.forEach(filter => {
                query = query.where(filter.key, 'like', `%${filter.value}%`);
            });

            // 2. 应用全局关键字 (混合 FTS + 回退)
            if (globalKeywords.length > 0) {
                const ftsQueryString = globalKeywords.map(k => `"${k.replace(/"/g, '""')}"*`).join(' AND ');

                // 尝试使用 FTS
                const ftsSubquery = caseKnex('fts_data_index')
                    .select('original_id')
                    .whereRaw(`fts_data_index MATCH ?`, [ftsQueryString])
                    .andWhere('original_table', tableName);

                // 回退: 标准 LIKE 搜索
                const searchableFields = limitLikeFallbackFields((schemaFields || [])
                    .filter(f => isAllowedField(f.key, allowedFields))
                    .filter(f => !NON_SEARCHABLE_SYSTEM_FIELDS.includes(f.key)));

                const normalSearchFields = searchableFields.map(f => f.key);

                query = query.where(builder => {
                    // 选项 A: 在 FTS 中找到
                    builder.whereIn('id', ftsSubquery);

                    // 选项 B: 回退 LIKE 搜索
                    builder.orWhere(fallbackBuilder => {
                        globalKeywords.forEach(keyword => {
                            fallbackBuilder.where(keywordGroup => {
                                keywordGroup.whereRaw(`extra_data LIKE ?`, [`%${keyword}%`]);

                                // 普通字段：LIKE
                                normalSearchFields.forEach(field => {
                                    keywordGroup.orWhere(field, 'like', `%${keyword}%`);
                                });
                            });
                        });
                    });
                });
            }
        }

        // 获取总数
        const countResult = await query.clone().count('* as count');
        const count = this.countValue(countResult[0]);

        // 应用排序
        let effectiveOrderBy = 'id';
        if (orderBy) {
            if (isAllowedField(orderBy, allowedFields)) {
                effectiveOrderBy = orderBy;
            } else {
                logger.warn(`[DataQuery] Ignored invalid order field: ${orderBy}`);
            }
        }
        const effectiveOrderDir = orderBy && effectiveOrderBy === orderBy
            ? (orderDir === 'desc' ? 'desc' : 'asc')
            : 'desc';
        let resolvedPage = pagination.page;

        if (locateId !== undefined && locateId !== null && String(locateId).trim()) {
            const locateFields = effectiveOrderBy === 'id'
                ? ['id']
                : ['id', effectiveOrderBy];
            const target = await query.clone()
                .select(locateFields)
                .where('id', locateId)
                .first();

            if (target) {
                const targetId = target.id;
                const targetOrderValue = target[effectiveOrderBy];
                const beforeTarget = query.clone().where(builder => {
                    const idComparator = effectiveOrderDir === 'desc' ? '>' : '<';
                    if (effectiveOrderBy === 'id') {
                        builder.where('id', idComparator, targetId);
                        return;
                    }

                    if (targetOrderValue === null || targetOrderValue === undefined) {
                        if (effectiveOrderDir === 'desc') {
                            builder.whereNotNull(effectiveOrderBy)
                                .orWhere(nullGroup => nullGroup
                                    .whereNull(effectiveOrderBy)
                                    .andWhere('id', idComparator, targetId));
                        } else {
                            builder.whereNull(effectiveOrderBy)
                                .andWhere('id', idComparator, targetId);
                        }
                        return;
                    }

                    const orderComparator = effectiveOrderDir === 'desc' ? '>' : '<';
                    builder.where(group => {
                        if (effectiveOrderDir === 'asc') group.whereNull(effectiveOrderBy);
                        group.orWhere(effectiveOrderBy, orderComparator, targetOrderValue)
                            .orWhere(sameValue => sameValue
                                .where(effectiveOrderBy, targetOrderValue)
                                .andWhere('id', idComparator, targetId));
                    });
                });
                const beforeCountResult = await beforeTarget.count('* as count');
                const beforeCount = this.countValue(beforeCountResult[0]);
                resolvedPage = Math.floor(beforeCount / pagination.pageSize) + 1;
            }
        }

        query = query.orderBy(effectiveOrderBy, effectiveOrderDir);
        if (effectiveOrderBy !== 'id') query = query.orderBy('id', effectiveOrderDir);

        // 获取分页结果
        const rawData = await query
            .limit(pagination.pageSize)
            .offset((resolvedPage - 1) * pagination.pageSize);

        // Encryption removed. Returning raw data.
        const data = rawData;
        // 银行流水补上可读的来源位置（审查报告 M-9）
        await decorateSourceLocation(caseKnex, tableName, data);

        return {
            data,
            total: count,
            page: resolvedPage,
            pageSize: pagination.pageSize,
            totalPages: Math.ceil(count / pagination.pageSize)
        };
    }

    /**
     * 获取指定字段的所有非空唯一值
     */
    static async getDistinctValues(caseKnex: Knex, dataType: string, field: string): Promise<string[]> {
        const dataSchema = getDataSchemaService();
        const tableName = await dataSchema.getTableName(dataType);
        await dataSchema.ensureTableExists(caseKnex, tableName, dataType);
        const schemaFields = await dataSchema.getSchemaFields(dataType);
        const allowedFields = createAllowedFieldSet(schemaFields);

        if (!isAllowedField(field, allowedFields)) {
            throw new Error(`非法字段: ${field}`);
        }

        const records = await caseKnex(tableName)
            .distinct(field)
            .whereNotNull(field)
            .andWhere(field, '!=', '')
            .pluck(field);

        return records;
    }

    /**
     * 按银行卡/账号聚合银行流水，供智能分析中心右侧摘要表使用。
     */
    static async queryBankCardSummaries(caseKnex: Knex, options: BankCardSummaryOptions): Promise<BankCardSummaryResult> {
        const {
            dataType = 'bank',
            filters = {},
            globalSearch,
            orderBy,
            orderDir
        } = options;
        const pagination = normalizePagination(
            options.page,
            options.pageSize,
            DEFAULT_BANK_SUMMARY_PAGE_SIZE,
            MAX_BANK_SUMMARY_PAGE_SIZE
        );
        const dataSchema = getDataSchemaService();
        const tableName = await dataSchema.getTableName(dataType);

        await dataSchema.ensureTableExists(caseKnex, tableName, dataType);

        const schemaFields = await dataSchema.getSchemaFields(dataType);
        const allowedFields = createAllowedFieldSet(schemaFields);
        const cardFields = this.allowedFields(['card_number', 'card_no'], allowedFields);
        const accountFields = this.allowedFields(['account', 'account_number'], allowedFields);
        const identityFields = Array.from(new Set([...cardFields, ...accountFields]));

        if (identityFields.length === 0) {
            throw new Error('银行流水缺少卡号或账号字段，无法汇总银行卡信息');
        }

        const keyParts = identityFields.map(field => `NULLIF(${this.quoteIdentifier(field)}, '')`);
        const keySql = `COALESCE(${[...keyParts, "'unknown:' || id"].join(', ')})`;
        const aggregateSql = (candidates: string[]) => {
            const fields = this.allowedFields(candidates, allowedFields);
            if (fields.length === 0) return "''";
            return `COALESCE(${fields.map(field => `MAX(NULLIF(${this.quoteIdentifier(field)}, ''))`).join(', ')}, '')`;
        };

        let baseQuery = caseKnex(tableName);

        const selectedCardValues = this.filterValues(filters.card_number || filters.card_no);
        if (selectedCardValues.length > 0) {
            baseQuery = baseQuery.where(builder => {
                identityFields.forEach((field, index) => {
                    const method = index === 0 ? 'whereIn' : 'orWhereIn';
                    (builder as any)[method](field, selectedCardValues);
                });
            });
        }

        Object.entries(filters).forEach(([key, value]) => {
            if (['card_number', 'card_no'].includes(key)) return;
            if (!isAllowedField(key, allowedFields)) {
                logger.warn(`[DataQuery] Ignored invalid bank summary filter field: ${key}`);
                return;
            }
            const values = this.filterValues(value);
            if (values.length === 0) return;
            if (Array.isArray(value)) {
                baseQuery = baseQuery.whereIn(key, values);
            } else {
                baseQuery = baseQuery.where(key, 'like', `%${values[0]}%`);
            }
        });

        if (globalSearch && globalSearch.trim()) {
            const searchableFields = this.allowedFields([
                'account',
                'account_number',
                'card_number',
                'card_no',
                'bank_name',
                'open_bank',
                'opening_bank',
                'open_org_name',
                'branch_name',
                'account_bank',
                'bank',
                'account_name',
                'id_card'
            ], allowedFields);
            const keywords = parseSearchTerms(globalSearch);
            if (searchableFields.length > 0) {
                keywords.forEach(keyword => {
                    baseQuery = baseQuery.where(builder => {
                        searchableFields.forEach((field, index) => {
                            const method = index === 0 ? 'where' : 'orWhere';
                            (builder as any)[method](field, 'like', `%${keyword}%`);
                        });
                    });
                });
            }
        }

        const transactionCountResult = await baseQuery.clone().count('* as count').first();
        const totalTransactions = this.countValue(transactionCountResult);
        const groupedCountResult = await caseKnex
            .from(baseQuery.clone()
                .select(caseKnex.raw(`${keySql} as summary_key`))
                .groupByRaw(keySql)
                .as('summary_groups'))
            .count('* as count')
            .first();
        const total = this.countValue(groupedCountResult);

        let summaryQuery = baseQuery.clone()
            .select(caseKnex.raw(`${keySql} as id`))
            .select(caseKnex.raw(`${aggregateSql(['account', 'account_number'])} as account`))
            .select(caseKnex.raw(`${aggregateSql(['card_number', 'card_no'])} as card_number`))
            .select(caseKnex.raw(`${aggregateSql(['bank_name', 'open_bank', 'opening_bank', 'open_org_name', 'branch_name', 'account_bank', 'bank'])} as bank_name`))
            .select(caseKnex.raw(`${aggregateSql(['account_name'])} as account_name`))
            .select(caseKnex.raw(`${aggregateSql(['id_card'])} as id_card`))
            .count({ recordCount: '*' })
            .groupByRaw(keySql);

        const sortMap: Record<string, string> = {
            account: 'account',
            card_number: 'card_number',
            bank_name: 'bank_name',
            account_name: 'account_name',
            id_card: 'id_card',
            recordCount: 'recordCount'
        };
        const sortKey = orderBy && sortMap[orderBy] ? sortMap[orderBy] : 'recordCount';
        summaryQuery = summaryQuery.orderBy(sortKey, orderDir === 'asc' ? 'asc' : 'desc');

        const data = await summaryQuery
            .limit(pagination.pageSize)
            .offset(pagination.offset);

        return {
            data: data.map(row => ({
                ...row,
                recordCount: Number(row.recordCount || 0)
            })),
            total,
            totalTransactions,
            page: pagination.page,
            pageSize: pagination.pageSize,
            totalPages: Math.ceil(total / pagination.pageSize)
        };
    }
}
