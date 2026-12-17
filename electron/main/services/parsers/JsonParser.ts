import { getContainer, getTypes } from '../../di/lazyContainer';

/**
 * @file JsonParser.ts
 * @description JSON 文件解析器，支持流式解析大型 JSON 数组文件
 * @author xq
 * @date 2025-01-16 12:55:00
 */
import { Knex } from 'knex';
import fs from 'fs';
import { BaseParser } from './BaseParser';
import { ImportOptions, ImportResult } from '../ImportTypes';
import { BatchIngestor } from '../processors/BatchIngestor';
import { DataMapper } from '../processors/DataMapper';
import { DataConfigService } from '../DataConfigService';
import StreamArray from 'stream-json/streamers/StreamArray';

export class JsonParser extends BaseParser {
    async parse(trx: Knex.Transaction, tableName: string, options: ImportOptions): Promise<ImportResult> {
        let batch: any[] = [];
        let totalImported = 0;
        let totalDuplicates = 0;
        let totalRows = 0;
        const skippedRows: any[] = options.skippedRows || [];

        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const typeConfig = config[options.dataType];

        // 使用流式处理以避免大型文件导致 OOM
        const stream = fs.createReadStream(options.sourceFile!).pipe(StreamArray.withParser());

        try {
            for await (const { key: rowIndex, value: row } of stream) {
                const mapping = options.mapping && Object.keys(options.mapping).length > 0
                    ? options.mapping
                    : Object.fromEntries(Object.keys(row).map(key => [key, key]));

                const mapped = DataMapper.mapRow(
                    row,
                    mapping,
                    options.customValues || {},
                    typeConfig,
                    skippedRows,
                    options.columnSplits,
                    options.debitCreditMappings,
                );
                if (mapped) {
                    BatchIngestor.setSourceRowMarker(mapped, undefined, Number(rowIndex) + 1);
                    batch.push(mapped);
                    totalRows++;
                }

                if (batch.length >= 500) {
                    const { inserted, duplicates } = await BatchIngestor.insertBatch(trx, tableName, batch, options.dataType, typeConfig, { overwrite: options.overwrite });
                    totalImported += inserted;
                    totalDuplicates += duplicates;
                    batch = [];
                    if (options.onProgress) options.onProgress({ imported: totalImported, duplicates: totalDuplicates, processed: totalRows, total: 0, phase: 'importing' });
                }
            }

            // 插入剩余数据
            if (batch.length > 0) {
                const { inserted, duplicates } = await BatchIngestor.insertBatch(trx, tableName, batch, options.dataType, typeConfig, { overwrite: options.overwrite });
                totalImported += inserted;
                totalDuplicates += duplicates;
                if (options.onProgress) options.onProgress({ imported: totalImported, duplicates: totalDuplicates, processed: totalRows, total: 0, phase: 'completing' });
            }

            const skippedCount = options.skippedRows ? options.skippedRows.length : 0;
            return {
                success: true,
                importedCount: totalImported,
                duplicateCount: totalDuplicates,
                totalCount: totalRows + skippedCount,
                skippedCount: skippedCount,
                validationErrors: skippedRows
            };

        } catch (error: any) {
            throw new Error(`JSON Parse Error: ${error.message}`);
        }
    }
}
