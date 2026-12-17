import type { Knex } from 'knex';
import path from 'path';
import type { ImportOptions, ImportResult } from '../ImportTypes';

export async function findSuccessfulImportLog(
    trx: Knex.Transaction,
    options: ImportOptions,
    fileHash: string,
): Promise<any | null> {
    const query = trx('import_logs')
        .where({
            case_id: Number(options.caseId),
            file_hash: fileHash,
            status: 'success',
        });

    if (options.sheetName) {
        if (typeof query.andWhere === 'function') {
            query.andWhere('sheet_name', options.sheetName);
        } else {
            query.where({ sheet_name: options.sheetName });
        }
    } else if (typeof query.whereNull === 'function') {
        query.whereNull('sheet_name');
    }

    return query.first();
}

export async function removePreviousImportLogs(
    trx: Knex.Transaction,
    options: ImportOptions,
    fileHash: string,
): Promise<void> {
    await trx('import_logs')
        .where({ case_id: Number(options.caseId), file_hash: fileHash })
        .delete();
}

export async function recordImportLog(
    trx: Knex.Transaction,
    options: ImportOptions,
    result: ImportResult,
    fileHash: string,
): Promise<void> {
    const record: Record<string, any> = {
        case_id: Number(options.caseId),
        file_name: path.basename(options.sourceFile!),
        file_path: options.sourceFile,
        file_hash: fileHash,
        sheet_name: options.sheetName || null,
        data_type: options.dataType,
        imported_count: result.importedCount,
        status: result.success ? 'success' : 'failed',
        import_time: new Date().toISOString(),
    };

    await trx('import_logs')
        .insert(record)
        .onConflict(['case_id', 'file_hash', 'sheet_name'])
        .merge(record);
}

export function createDuplicateImportResult(fileHash: string): ImportResult {
    return {
        success: false,
        message: '重复文件：该文件已被导入过',
        importedCount: 0,
        duplicateCount: 0,
        totalCount: 0,
        skippedCount: 0,
        needConfirm: true,
        fileHash,
    };
}
