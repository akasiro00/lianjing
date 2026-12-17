import { getContainer, getTypes } from '../../di/lazyContainer';
/**
 * @file CsvParser.ts
 * @description CSV 文件解析器，负责读取和解析 CSV 格式的数据文件
 * @author xq
 * @date 2025-01-16 12:45:00
 */
import { Knex } from 'knex';
import fs from 'fs';
import { Transform } from 'stream';
import csv from 'csv-parser';
import * as logger from '../../utils/logger';
import { BaseParser } from './BaseParser';
import { ImportOptions, ImportResult } from '../ImportTypes';
import { BatchIngestor } from '../processors/BatchIngestor';
import { DataMapper } from '../processors/DataMapper';
import { DataConfigService } from '../DataConfigService';

type CsvEncoding = 'utf8' | 'gb18030' | 'utf16le';

/**
 * 采样探测 CSV 编码：BOM 优先，其次严格 UTF-8 校验，失败按 GB18030（GBK 超集）处理。
 * 中文银行导出的 CSV 大量使用 GBK 编码，不检测会全程乱码入库。
 */
function detectCsvEncoding(filePath: string): CsvEncoding {
    const fd = fs.openSync(filePath, 'r');
    let sample: Buffer;
    try {
        const buffer = Buffer.alloc(64 * 1024);
        const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, 0);
        sample = buffer.subarray(0, bytesRead);
    } finally {
        fs.closeSync(fd);
    }
    if (sample.length >= 2 && sample[0] === 0xFF && sample[1] === 0xFE) return 'utf16le';
    if (sample.length >= 3 && sample[0] === 0xEF && sample[1] === 0xBB && sample[2] === 0xBF) return 'utf8';

    const strictUtf8 = new TextDecoder('utf-8', { fatal: true });
    // 采样可能截断末尾多字节字符，允许剔除最多 3 个尾部字节后重试
    for (let trim = 0; trim <= 3 && trim < sample.length; trim++) {
        try {
            strictUtf8.decode(sample.subarray(0, sample.length - trim));
            return 'utf8';
        } catch {
            // 继续剔除尾字节重试
        }
    }
    return 'gb18030';
}

function createDecodeStream(encoding: CsvEncoding): Transform {
    const decoder = new TextDecoder(encoding);
    return new Transform({
        transform(chunk: Buffer, _enc, callback) {
            callback(null, decoder.decode(chunk, { stream: true }));
        },
        flush(callback) {
            callback(null, decoder.decode());
        },
    });
}

export class CsvParser extends BaseParser {
    async parse(trx: Knex.Transaction, tableName: string, options: ImportOptions): Promise<ImportResult> {
        let batch: any[] = [];
        let totalImported = 0;
        let totalDuplicates = 0;
        let totalRows = 0;
        const skippedRows: any[] = options.skippedRows || [];

        // 获取用于表头匹配的映射配置
        const config = (await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig());
        const typeConfig = config[options.dataType];
        const aliases = new Map<string, string>();
        if (typeConfig && typeConfig.fields) {
            typeConfig.fields.forEach((f: any) => {
                if (f.aliases) f.aliases.forEach((a: any) => aliases.set(a, f.key));
                aliases.set(f.label, f.key);
                aliases.set(f.key, f.key);
            });
        }

        const hasExplicitMapping = Boolean(options.mapping && Object.keys(options.mapping).length > 0);
        const mapHeader = ({ header }: any) => {
            const clean = header.trim();
            // 前端显式传入 options.mapping 时保留原始表头名，避免改写为系统键后与 mapping 失配
            if (hasExplicitMapping) return clean;
            if (aliases.has(clean)) return aliases.get(clean);
            return clean; // 如果未找到系统键，则保留原始值
        };

        const encoding = detectCsvEncoding(options.sourceFile!);
        if (encoding !== 'utf8') {
            logger.info(`[CsvParser] Detected non-UTF8 encoding: ${encoding}, decoding transparently`);
        }
        const stream = fs.createReadStream(options.sourceFile!)
            .pipe(createDecodeStream(encoding))
            .pipe(csv({ mapHeaders: mapHeader }));

        let dataRowIndex = 0;
        for await (const row of stream) {
            const rowObj: any = {};
            // CSV Parser 如果存在表头，已经将行映射为对象
            // 如果表头已被 mapHeader 重新映射，则键为系统键（或原始键）
            // 但我们也需要支持 `options.mapping` 覆盖吗？
            // 通常 CSV 导入依赖于自动表头匹配。
            // 让我们假设行键就是我们需要映射的来源。

            // 为了与 ExcelParser/DataMapper 保持一致，我们需要一个映射对象。
            // 如果 `mapHeader` 已经转换为系统键，那么映射就是恒等映射。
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
            dataRowIndex++;
            if (mapped) {
                // 文件行号 = 数据行序号 + 1（表头占第 1 行）
                BatchIngestor.setSourceRowMarker(mapped, undefined, dataRowIndex + 1);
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
    }
}
