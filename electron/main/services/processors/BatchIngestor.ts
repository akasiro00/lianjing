/**
 * @file BatchIngestor.ts
 * @description 批量数据摄入器，负责计算哈希、去重和批量插入数据库
 * @author xq
 * @date 2025-01-16 13:00:00
 */
import { Knex } from 'knex';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import * as logger from '../../utils/logger';
import { ImportOptions } from '../ImportTypes';
import SearchService from '../SearchService';
import { attachProvenance, currentImportFileHash, PROVENANCE_COLUMNS, recordRowLocation, sourceRowMarkerOf } from './rowProvenance';
import { dropCrossFileSerialDuplicates } from './crossFileOverlap';

const HASH_EXCLUDED_KEYS = new Set(['row_hash', 'extra_data', ...Object.keys(PROVENANCE_COLUMNS)]);

export class BatchIngestor {
    /**
     * duplicateDetails 只保留采样：完整行对象无上限累积并经 IPC 回传会在大文件重复导入时内存暴涨。
     * duplicates 计数始终是准确总数，样本仅供界面展示核对。
     */
    static readonly MAX_DUPLICATE_DETAIL_SAMPLES = 100;

    /**
     * 映射后的行对象的源位置（"工作表:行号"）登记在 rowProvenance 里，不写进行对象本身，避免被当成列插入数据库。
     * 解析器在 DataMapper.mapRow 之后调用 setSourceRowMarker 登记，insertBatch 计算哈希时读取。
     */

    /**
     * 行对象 → 旧版哈希（不含源行标记）。
     * 源行标记加入哈希之前导入的数据用的是旧版哈希，insertBatch 用它识别"已经导入过"的行，
     * 避免升级后重复导入同一文件时整批重复入库。
     */
    private static readonly legacyRowHashes = new WeakMap<object, string>();

    /**
     * 同一导入事务内已被认领的旧版哈希。旧版哈希会把同值的多笔交易合并成一条，
     * 重新导入时只让其中一笔对上库里那条，其余按新哈希入库，找回当初被误删的交易。
     */
    private static readonly claimedLegacyHashes = new WeakMap<object, Set<string>>();

    static setSourceRowMarker(row: any, sheetName: string | undefined, rowNumber: number | string): void {
        recordRowLocation(row, sheetName, rowNumber);
    }

    static appendDuplicateSamples(target: any[], incoming: any[]): void {
        for (const row of incoming) {
            if (target.length >= this.MAX_DUPLICATE_DETAIL_SAMPLES) return;
            target.push(row);
        }
    }

    /**
     * 计算文件的 SHA-256 哈希值
     */
    static async calculateFileHash(filePath: string): Promise<string> {
        return new Promise((resolve, reject) => {
            const hash = crypto.createHash('sha256');
            const stream = fs.createReadStream(filePath);
            stream.on('error', err => reject(err));
            stream.on('data', chunk => hash.update(chunk));
            stream.on('end', () => resolve(hash.digest('hex')));
        });
    }

    /**
     * 计算单行的哈希值以检测重复
     */
    static calculateRowHash(row: any, dataType: string, config: any, options: { uniqueKeys?: string[], sourceRowMarker?: string } = {}): string {
        let keysToHash: string[] = [];
        // 是否处于"全字段兜底"模式：此模式下两笔字段值完全相同的真实交易（如同日两笔等额转账）
        // 会得到相同哈希而被误判重复丢弃，需要拼入源行标记加以区分
        let usesAllKeysFallback = false;

        // 显式去重键的空值防护：若该行所有去重键的值都为空（如流水号缺失），
        // 用这些键计算哈希会让全部空值行合并成同一个哈希而被大批误判重复，
        // 此时必须回退到全字段兜底
        const hasAnyKeyValue = (keys: string[]) => keys.some(
            (key) => String(row[key] ?? '').trim() !== '',
        );

        // 1. 优先使用传入的 uniqueKeys (来自 DataImporter 或配置)
        if (options.uniqueKeys && options.uniqueKeys.length > 0 && hasAnyKeyValue(options.uniqueKeys)) {
            keysToHash = options.uniqueKeys;
        }
        // 2. 回退到 DataConfig 中的 uniqueKeys
        else if (config && config.uniqueKeys && config.uniqueKeys.length > 0 && hasAnyKeyValue(config.uniqueKeys)) {
            keysToHash = config.uniqueKeys;
        }
        // 3. 回退到 DataConfig 中的 deduplication_keys (旧版)
        else if (config && config.deduplication_keys && config.deduplication_keys.length > 0) {
            // 检查所有键是否存在
            const hasAllKeys = config.deduplication_keys.every((k: string) => row[k] !== undefined && row[k] !== null);
            if (hasAllKeys) {
                keysToHash = config.deduplication_keys.sort();
            } else {
                keysToHash = Object.keys(row).sort();
                usesAllKeysFallback = true;
            }
        }
        // 4. 默认：所有键
        else {
            keysToHash = Object.keys(row).sort();
            usesAllKeysFallback = true;
        }
        // extra_data（未映射列原文）和来源列不参与去重：它们随文件格式变化，同一笔交易不同文件导入时也应判为重复
        if (usesAllKeysFallback) {
            keysToHash = keysToHash.filter(key => !HASH_EXCLUDED_KEYS.has(key));
        }

        let dataStr = keysToHash.map(k => `${k}:${row[k]}`).join('|');
        // 同一源文件同一行号的重复导入仍会命中相同哈希（重复导入检测保留），
        // 不同行的同值真实交易则因行号不同而不再被吞
        if (usesAllKeysFallback && options.sourceRowMarker) {
            if (row && typeof row === 'object') {
                this.legacyRowHashes.set(row, crypto.createHash('md5').update(dataStr).digest('hex'));
            }
            dataStr += `|__source_row:${options.sourceRowMarker}`;
        }
        return crypto.createHash('md5').update(dataStr).digest('hex');
    }

    /**
     * 对带旧版哈希的行：新哈希已在库里 → 保持不变（按新哈希去重）；
     * 否则旧版哈希在库里且本事务尚未认领 → 改用旧版哈希，让它对上升级前导入的那一条。
     */
    private static async remapToLegacyHashes(trx: Knex.Transaction, tableName: string, batch: any[]): Promise<void> {
        const candidates = batch.filter(row => this.legacyRowHashes.has(row));
        if (candidates.length === 0) return;

        const CHUNK = 400;
        const lookup = async (hashes: string[]): Promise<Set<string>> => {
            const found = new Set<string>();
            for (let i = 0; i < hashes.length; i += CHUNK) {
                const rows = await trx(tableName).select('row_hash').whereIn('row_hash', hashes.slice(i, i + CHUNK));
                rows.forEach((item: any) => found.add(item.row_hash));
            }
            return found;
        };
        const existingNew = await lookup(candidates.map(row => row.row_hash));
        const pending = candidates.filter(row => !existingNew.has(row.row_hash));
        if (pending.length === 0) return;
        const existingLegacy = await lookup(Array.from(new Set(pending.map(row => this.legacyRowHashes.get(row)!))));
        if (existingLegacy.size === 0) return;

        let claimed = this.claimedLegacyHashes.get(trx);
        if (!claimed) {
            claimed = new Set();
            this.claimedLegacyHashes.set(trx, claimed);
        }
        for (const row of pending) {
            const legacy = this.legacyRowHashes.get(row)!;
            if (existingLegacy.has(legacy) && !claimed.has(legacy)) {
                claimed.add(legacy);
                row.row_hash = legacy;
            }
        }
    }

    /**
     * 批量插入行并进行去重
     */
    static async insertBatch(trx: Knex.Transaction, tableName: string, batch: any[], dataType: string, config: any, options: { forceRowImport?: boolean, overwrite?: boolean } = {}): Promise<{ inserted: number, duplicates: number, duplicateDetails: any[] }> {
        if (!batch || batch.length === 0) return { inserted: 0, duplicates: 0, duplicateDetails: [] };

        let insertedCount = 0;
        let duplicateCount = 0;
        const duplicateDetails: any[] = [];
        const { forceRowImport, overwrite } = options;

        logger.info(`[BatchIngestor] insertBatch called. Overwrite=${overwrite}, Force=${forceRowImport}, BatchSize=${batch.length}`);

        // 1. 计算哈希
        batch.forEach(row => {
            if (!row.row_hash) {
                // 解析器登记了源位置时拼入哈希：同值的真实交易（同日同对手同金额）不会被当成重复丢弃
                row.row_hash = this.calculateRowHash(row, dataType, config, {
                    sourceRowMarker: sourceRowMarkerOf(row),
                });
            }
            // 如果强制导入（旧版模式），通过修改哈希立即确保唯一性
            // 已弃用，建议使用 overwrite，但为了兼容性保留
            if (forceRowImport && !overwrite) {
                row.row_hash = `${row.row_hash}_forced_${crypto.randomBytes(4).toString('hex')}`;
            }
        });

        // 0. 如果是旧版强制导入（追加模式），跳过所有去重逻辑
        if (forceRowImport && !overwrite) {
            await trx.batchInsert(tableName, batch, 50);
            return { inserted: batch.length, duplicates: 0, duplicateDetails: [] };
        }

        await this.remapToLegacyHashes(trx, tableName, batch);
        // 来源列在 row_hash 之后写入，不参与去重哈希（审查报告 M-9）
        await attachProvenance(trx, tableName, batch);

        // 1.5 批次内去重
        // 无论是 Upsert 还是 Insert，我们仍然需要批次内的唯一键以避免 SQL 错误
        const uniqueBatch = new Map<string, any>();
        batch.forEach(row => {
            if (row.row_hash) {
                if (uniqueBatch.has(row.row_hash)) {
                    // 对于批次内的重复项，我们保留最后一个（假设后面的行更新前面的行）
                    // 被替换的被视为“重复”（或被忽略/覆盖的版本）
                    const overwrittenRow = uniqueBatch.get(row.row_hash);
                    BatchIngestor.appendDuplicateSamples(duplicateDetails, [overwrittenRow]);

                    uniqueBatch.set(row.row_hash, row);
                    duplicateCount++;
                } else {
                    uniqueBatch.set(row.row_hash, row);
                }
            }
        });
        const batchToProcess = Array.from(uniqueBatch.values());

        // 2. 执行逻辑
        if (overwrite) {
            // === UPSERT MODE ===
            if (batchToProcess.length > 0) {
                // 确定要合并（更新）的列
                // 排除不可变列：id, case_id, created_at, row_hash
                const firstRow = batchToProcess[0];
                const columnsToUpdate = Object.keys(firstRow).filter(k =>
                    !['id', 'case_id', 'created_at', 'row_hash'].includes(k)
                );

                try {
                    // chunks 通常由 batchInsert 处理，但 onConflict 是特定方言。
                    // Knex batchInsert 不容易支持 onConflict 链式调用。
                    // 我们必须手动分块。
                    const CHUNK_SIZE = 50;
                    for (let i = 0; i < batchToProcess.length; i += CHUNK_SIZE) {
                        const chunk = batchToProcess.slice(i, i + CHUNK_SIZE);
                        await trx(tableName)
                            .insert(chunk)
                            .onConflict('row_hash')
                            .merge(columnsToUpdate);
                    }

                    insertedCount = batchToProcess.length;
                    // 在 upsert 中，我们将所有处理过的行视为“插入/更新”
                    // 重复计数仅针对此处的批次内重复项，因为 DB 冲突已解决。
                } catch (e: any) {
                    logger.error(`[BatchIngestor] Upsert failed`, e);
                    throw e;
                }
            }
        } else {
            // === INSERT IGNORE 模式 (原始) ===
            // 检查 DB
            const hashes = batchToProcess.map(r => r.row_hash);
            if (hashes.length === 0) return { inserted: 0, duplicates: duplicateCount, duplicateDetails };

            const existing = await trx(tableName)
                .select('row_hash')
                .whereIn('row_hash', hashes);

            const existingHashes = new Set(existing.map(r => r.row_hash));

            // Filter
            const toInsertByHash = batchToProcess.filter(r => {
                if (existingHashes.has(r.row_hash)) {
                    duplicateCount++;
                    BatchIngestor.appendDuplicateSamples(duplicateDetails, [r]); // DB duplicate
                    return false;
                }
                return true;
            });
            // 跨文件重叠第 1 档（审查报告 M-1）：其他文件里已有相同卡号 + 交易流水号 + 子流水号的，视为重复
            const serialDuplicates = new Set(await dropCrossFileSerialDuplicates(trx, tableName, toInsertByHash, currentImportFileHash()));
            const toInsert = serialDuplicates.size
                ? toInsertByHash.filter(r => {
                    if (!serialDuplicates.has(r)) return true;
                    duplicateCount++;
                    BatchIngestor.appendDuplicateSamples(duplicateDetails, [r]);
                    return false;
                })
                : toInsertByHash;

            if (toInsert.length > 0) {
                await trx.batchInsert(tableName, toInsert, 50);
                insertedCount = toInsert.length;
            }
        }

        // 3. 后处理：FTS 索引
        // 优化：我们依赖 DB 触发器 (ensureFtsTriggers) 自动维护 FTS 索引。
        // 这里的手动索引是多余的，并且会导致大量更新时的严重性能下降。
        // 我们仅记录用于调试目的。
        if (insertedCount > 0) {
            logger.info(`[BatchIngestor] Batch processing completed. Triggers should handle FTS indexing. Inserted=${insertedCount}, Duplicates=${duplicateCount}`);
        }

        return { inserted: insertedCount, duplicates: duplicateCount, duplicateDetails };
    }
}

