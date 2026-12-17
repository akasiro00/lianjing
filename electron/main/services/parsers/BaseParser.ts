/**
 * @file BaseParser.ts
 * @description 基础解析器抽象类，定义所有文件解析器的标准接口
 * @author xq
 * @date 2025-01-16 12:45:00
 */
import { Knex } from 'knex';
import { ImportOptions, ImportResult } from '../ImportTypes';

export abstract class BaseParser {
    /**
     * 解析文件并导入数据
     * @param trx 数据库事务对象
     * @param tableName 目标表名
     * @param options 导入选项
     * @returns 导入结果
     */
    abstract parse(trx: Knex.Transaction, tableName: string, options: ImportOptions): Promise<ImportResult>;
}
