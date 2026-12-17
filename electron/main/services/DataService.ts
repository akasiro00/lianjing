/**
 * @file DataService.ts
 * @description 数据服务外观类，聚合了 Schema、Query 和 Importer 的功能，提供统一的数据操作接口
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import DataSchema from './DataSchema';
import DataQuery, { BankCardSummaryOptions, BankCardSummaryResult, QueryOptions, QueryResult } from './DataQuery';
import { DataImporter } from './DataImporter';
import { ImportOptions, ImportResult } from './ImportTypes';

import { DataConfigService } from './DataConfigService';
import { getContainer, getTypes } from '../di/lazyContainer';

/**
 * DataService - 数据操作的外观类
 * 聚合来自 Schema、Query 和 Importer 的功能
 */
import { injectable } from 'inversify';

/**
 * DataService - 数据操作的外观类
 * 聚合来自 Schema、Query 和 Importer 的功能
 */
@injectable()
export class DataService {
    // --- Schema 委托 ---
    static async getSchemaFields(dataType: string): Promise<any[]> {
        return getContainer().get<DataSchema>(getTypes().DataSchema).getSchemaFields(dataType);
    }

    static async getTableName(dataType: string): Promise<string> {
        return getContainer().get<DataSchema>(getTypes().DataSchema).getTableName(dataType);
    }

    static async ensureTableExists(knex: Knex, tableName: string, dataType: string): Promise<void> {
        return getContainer().get<DataSchema>(getTypes().DataSchema).ensureTableExists(knex, tableName, dataType);
    }

    static generateRowHash(row: any, typeConfig: any, dataType: string): string {
        return getContainer().get<DataSchema>(getTypes().DataSchema).generateRowHash(row, typeConfig, dataType);
    }

    // --- Query 委托 ---
    // ...
    static async queryData(knex: Knex, options: QueryOptions): Promise<QueryResult> {
        const result = await DataQuery.queryData(knex, options);
        // if (result && result.data && Array.isArray(result.data)) {
        //     // 优化的针对性解密
        //     EncryptionService.decryptRows(result.data);
        // }
        return result;
    }

    static async getDistinctValues(caseKnex: Knex, dataType: string, field: string): Promise<string[]> {
        return DataQuery.getDistinctValues(caseKnex, dataType, field);
    }

    static async getBankCardSummaries(knex: Knex, options: BankCardSummaryOptions): Promise<BankCardSummaryResult> {
        return DataQuery.queryBankCardSummaries(knex, options);
    }

    // --- Import 委托 ---

    // 旧版支持：将 "importData" (基于数组) 重定向到 DataImporter.importFromArray
    static async importData(caseKnex: Knex, options: ImportOptions): Promise<ImportResult> {
        return DataImporter.importFromArray(caseKnex, options);
    }

    // 旧版支持：deduplicateInBatch
    static async deduplicateInBatch(data: any[], dataType: string): Promise<{ unique: any[], duplicateCount: number }> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const typeConfig = config[dataType];

        // 如果缺失则强制生成哈希
        data.forEach(row => {
            if (!row.row_hash) row.row_hash = getContainer().get<DataSchema>(getTypes().DataSchema).generateRowHash(row, typeConfig, dataType);
        });
        return DataImporter.deduplicateInBatch(data);
    }
}
