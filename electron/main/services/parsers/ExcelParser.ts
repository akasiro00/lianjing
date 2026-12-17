/**
 * @file ExcelParser.ts
 * @description Excel 解析入口，按场景委托给预览、流式导入和图片导入解析器。
 */

import type { Knex } from 'knex';
import { BaseParser } from './BaseParser';
import type { ImportOptions, ImportResult, InspectResult } from '../ImportTypes';
import { inspectExcelFile } from './excel/ExcelInspector';
import { parseExcelStream } from './excel/ExcelStreamParser';
import { parseExcelWithImages } from './excel/ExcelImageParser';

export class ExcelParser extends BaseParser {
    static async inspect(filePath: string): Promise<InspectResult[]> {
        return inspectExcelFile(filePath);
    }

    async parse(trx: Knex.Transaction, tableName: string, options: ImportOptions): Promise<ImportResult> {
        if (options.dataType === 'personal_info') {
            return this.parseFullWithImages(trx, tableName, options);
        }

        return parseExcelStream(trx, tableName, options);
    }

    async parseFullWithImages(
        trx: Knex.Transaction,
        tableName: string,
        options: ImportOptions,
    ): Promise<ImportResult> {
        return parseExcelWithImages(trx, tableName, options);
    }
}
