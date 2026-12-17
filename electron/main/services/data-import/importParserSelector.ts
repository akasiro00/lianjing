import type { Knex } from 'knex';
import path from 'path';
import * as logger from '../../utils/logger';
import type { ImportOptions, ImportResult } from '../ImportTypes';
import { inferImportFileExtension } from '../importFileFormat';
import { CsvParser } from '../parsers/CsvParser';
import { ExcelParser } from '../parsers/ExcelParser';
import { JsonParser } from '../parsers/JsonParser';
import { LegacyExcelParser } from '../parsers/LegacyExcelParser';
import { parseWorkbookBankStatementIfMatched } from '../parsers/WorkbookBankStatementParser';

export function getImportFileExtension(sourceFile: string): string {
    if (!sourceFile) return '';
    try {
        return inferImportFileExtension(sourceFile);
    } catch (error) {
        return path.extname(sourceFile).toLowerCase();
    }
}

export async function parseImportFile(
    trx: Knex.Transaction,
    tableName: string,
    options: ImportOptions,
): Promise<ImportResult> {
    const ext = getImportFileExtension(options.sourceFile || '');

    if (ext === '.csv') {
        return new CsvParser().parse(trx, tableName, options);
    }

    if (ext === '.json') {
        return new JsonParser().parse(trx, tableName, options);
    }

    if (ext === '.xlsx' || ext === '.xls') {
        return parseExcelImport(trx, tableName, options, ext);
    }

    throw new Error(`Unsupported file format: ${ext}`);
}

async function parseExcelImport(
    trx: Knex.Transaction,
    tableName: string,
    options: ImportOptions,
    ext: string,
): Promise<ImportResult> {
    const workbookAdapterResult = await parseWorkbookBankStatementIfMatched(trx, tableName, options);
    if (workbookAdapterResult) return workbookAdapterResult;

    try {
        if (ext === '.xls') {
            throw new Error('Force Legacy for .xls');
        }

        logger.info('[DataImporter] Attempting Stream Import (ExcelParser)...');
        // 流式解析在保存点里执行：中途失败时回滚它已写入的批次，否则回退解析器会把这些行再写一遍
        const skippedBefore = options.skippedRows?.length ?? 0;
        try {
            return await trx.transaction(savepoint => createParser(ExcelParser).parse(savepoint, tableName, options));
        } catch (streamError) {
            if (options.skippedRows) options.skippedRows.length = skippedBefore;
            throw streamError;
        }
    } catch (streamError: any) {
        logger.warn(`[DataImporter] Stream/ExcelJS failed (${streamError.message}). Falling back to Legacy Parser (SheetJS)...`);
        return createParser(LegacyExcelParser).parse(trx, tableName, options);
    }
}

function createParser(ParserCtor: any): { parse: (trx: Knex.Transaction, tableName: string, options: ImportOptions) => Promise<ImportResult> } {
    try {
        return new ParserCtor();
    } catch (error) {
        return ParserCtor();
    }
}
