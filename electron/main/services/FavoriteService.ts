import { injectable } from 'inversify';

import type {
    FavoriteBatchRequest,
    FavoriteBatchResult,
    FavoriteCheckRequest,
    FavoriteCheckResult,
    FavoriteDuplicateMode,
    FavoriteListRequest,
    FavoriteListResult,
    FavoriteMapItem,
    FavoriteRemoveRequest,
    FavoriteUpdateCommentRequest,
    IpcResponse,
} from '../../common/types';
import { getCaseDatabase } from '../database';
import * as logger from '../utils/logger';
import DataQuery from './DataQuery';
import { getDataSchemaService } from './data-schema/dataSchemaAccessor';

interface FavoriteStorageRow {
    id: number;
    target_table: string;
    target_id: string;
    comment?: string;
    snapshot_json?: string;
    created_at?: string;
    updated_at?: string;
}

interface ResolvedRows {
    rows: any[];
    targetIds: string[];
}

const MAX_FAVORITE_QUERY_PAGE_SIZE = 1000;
const MAX_FAVORITE_LIST_PAGE_SIZE = 500;
// 按筛选批量收藏的行数上限：每条收藏都会存整行 JSON 快照，无上限等于把整表复制进收藏表
const MAX_FAVORITE_BATCH_ROWS = 50_000;
const FAVORITE_INSERT_CHUNK_SIZE = 200;

function nowIso() {
    return new Date().toISOString();
}

function normalizePage(value: unknown, fallback: number) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function normalizeListPagination(page?: number, pageSize?: number) {
    const normalizedPage = normalizePage(page, 1);
    const normalizedPageSize = Math.min(
        normalizePage(pageSize, 50),
        MAX_FAVORITE_LIST_PAGE_SIZE,
    );
    return {
        page: normalizedPage,
        pageSize: normalizedPageSize,
        offset: (normalizedPage - 1) * normalizedPageSize,
    };
}

function uniqueStrings(values: Array<string | number | undefined | null>) {
    return Array.from(new Set(values.map(value => String(value ?? '').trim()).filter(Boolean)));
}

function chunk<T>(items: T[], size: number) {
    const chunks: T[][] = [];
    for (let index = 0; index < items.length; index += size) {
        chunks.push(items.slice(index, index + size));
    }
    return chunks;
}

function safeParseSnapshot(snapshot?: string) {
    if (!snapshot) return {};
    try {
        const parsed = JSON.parse(snapshot);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function mergeComments(oldComment: string | undefined, newComment: string) {
    const previous = String(oldComment || '').trim();
    const next = String(newComment || '').trim();
    if (!previous) return next;
    if (!next) return previous;
    return `${previous}\n${next}`;
}

@injectable()
export class FavoriteService {
    private validateTargetTable(targetTable: string): string {
        const normalized = String(targetTable || '').trim();
        if (!/^[a-zA-Z0-9_]+$/.test(normalized)) {
            throw new Error(`Invalid target table name: ${targetTable}`);
        }
        return normalized;
    }

    private getRowTargetId(row: any): string {
        return String(row?.id ?? row?._result_id ?? row?.row_index ?? '').trim();
    }

    private dedupeRows(rows: any[]): any[] {
        const byId = new Map<string, any>();
        rows.forEach(row => {
            const id = this.getRowTargetId(row);
            if (id) byId.set(id, row);
        });
        return Array.from(byId.values());
    }

    private async fetchRowsByIds(caseKnex: any, dataType: string, ids: string[]) {
        if (ids.length === 0) return [];

        const dataSchema = getDataSchemaService();
        const tableName = await dataSchema.getTableName(dataType);
        await dataSchema.ensureTableExists(caseKnex, tableName, dataType);

        const rows: any[] = [];
        for (const idChunk of chunk(ids, 500)) {
            const chunkRows = await caseKnex(tableName).whereIn('id', idChunk);
            rows.push(...chunkRows);
        }
        return rows;
    }

    private async fetchRowsByQuery(caseKnex: any, request: FavoriteBatchRequest | FavoriteCheckRequest) {
        const dataType = request.dataType || request.targetTable;
        const rows: any[] = [];
        let page = 1;
        let total = 0;

        do {
            const result = await DataQuery.queryData(caseKnex, {
                dataType,
                page,
                pageSize: MAX_FAVORITE_QUERY_PAGE_SIZE,
                filters: request.filters,
                globalSearch: request.globalSearch,
                orderBy: request.orderBy,
                orderDir: request.orderDir,
            });
            total = result.total;
            if (total > MAX_FAVORITE_BATCH_ROWS) {
                throw new Error(`筛选命中 ${total} 条，超过单次收藏上限 ${MAX_FAVORITE_BATCH_ROWS} 条，请缩小筛选范围`);
            }
            // 空页保护：数据在翻页期间被删除导致 total 与实际不符时不能死循环
            if (result.data.length === 0) break;
            rows.push(...result.data);
            page += 1;
        } while (rows.length < total);

        return rows;
    }

    private async resolveRows(request: FavoriteBatchRequest | FavoriteCheckRequest): Promise<ResolvedRows> {
        const caseKnex = await getCaseDatabase(request.caseId);
        const dataType = request.dataType || request.targetTable;

        const explicitRows = Array.isArray(request.rows) ? this.dedupeRows(request.rows) : [];
        if (explicitRows.length > 0) {
            const targetIds = uniqueStrings(explicitRows.map(row => this.getRowTargetId(row)));
            return { rows: explicitRows, targetIds };
        }

        const ids = uniqueStrings(request.targetIds || []);
        if (ids.length > 0) {
            const rows = await this.fetchRowsByIds(caseKnex, dataType, ids);
            return { rows: this.dedupeRows(rows), targetIds: ids };
        }

        const rows = await this.fetchRowsByQuery(caseKnex, request);
        const dedupedRows = this.dedupeRows(rows);
        return {
            rows: dedupedRows,
            targetIds: uniqueStrings(dedupedRows.map(row => this.getRowTargetId(row))),
        };
    }

    private async loadExisting(caseKnex: any, targetTable: string, targetIds: string[]) {
        const existing = new Map<string, FavoriteStorageRow>();
        if (targetIds.length === 0) return existing;

        for (const idChunk of chunk(targetIds, 500)) {
            const rows = await caseKnex('data_favorites')
                .where('target_table', targetTable)
                .whereIn('target_id', idChunk)
                .select('*');
            rows.forEach((row: FavoriteStorageRow) => {
                existing.set(String(row.target_id), row);
            });
        }

        return existing;
    }

    private buildCheckResult(targetIds: string[], existing: Map<string, FavoriteStorageRow>): FavoriteCheckResult {
        const duplicateIds = targetIds.filter(id => existing.has(id));
        return {
            total: targetIds.length,
            duplicateCount: duplicateIds.length,
            duplicateIds,
        };
    }

    async checkDuplicates(request: FavoriteCheckRequest): Promise<IpcResponse<FavoriteCheckResult>> {
        try {
            const targetTable = this.validateTargetTable(request.targetTable);
            const caseKnex = await getCaseDatabase(request.caseId);
            const resolved = await this.resolveRows({ ...request, targetTable });
            const existing = await this.loadExisting(caseKnex, targetTable, resolved.targetIds);

            return {
                success: true,
                data: this.buildCheckResult(resolved.targetIds, existing),
            };
        } catch (error: any) {
            logger.error('[FavoriteService] Failed to check duplicates', { error: error.message });
            return { success: false, message: error.message };
        }
    }

    async addFavorites(request: FavoriteBatchRequest): Promise<IpcResponse<FavoriteBatchResult>> {
        try {
            const targetTable = this.validateTargetTable(request.targetTable);
            const caseKnex = await getCaseDatabase(request.caseId);
            const resolved = await this.resolveRows({ ...request, targetTable });
            const existing = await this.loadExisting(caseKnex, targetTable, resolved.targetIds);
            const check = this.buildCheckResult(resolved.targetIds, existing);
            const duplicateMode: FavoriteDuplicateMode = request.duplicateMode || 'cancel';

            if (check.duplicateCount > 0 && duplicateMode === 'cancel') {
                return {
                    success: false,
                    data: {
                        ...check,
                        inserted: 0,
                        updated: 0,
                        skipped: 0,
                        needConfirm: true,
                    },
                    message: '存在已收藏数据，请选择重复处理方式',
                };
            }

            const comment = String(request.comment || '');
            const timestamp = nowIso();
            let inserted = 0;
            let updated = 0;
            let skipped = 0;

            await caseKnex.transaction(async (trx: any) => {
                // 新增行批量插入（逐行 await insert 在大批量收藏时是 N+1）；
                // 更新因 merge 模式的批注逐条不同仍按行执行，其数量受已有重复数约束
                const rowsToInsert: Array<Record<string, unknown>> = [];
                for (const row of resolved.rows) {
                    const targetId = this.getRowTargetId(row);
                    if (!targetId) {
                        skipped += 1;
                        continue;
                    }

                    const existingRow = existing.get(targetId);
                    if (existingRow) {
                        if (duplicateMode === 'skip') {
                            skipped += 1;
                            continue;
                        }

                        const nextComment = duplicateMode === 'merge'
                            ? mergeComments(existingRow.comment, comment)
                            : comment;
                        await trx('data_favorites')
                            .where({ target_table: targetTable, target_id: targetId })
                            .update({
                                comment: nextComment,
                                snapshot_json: JSON.stringify(row),
                                updated_at: timestamp,
                            });
                        updated += 1;
                        continue;
                    }

                    rowsToInsert.push({
                        target_table: targetTable,
                        target_id: targetId,
                        comment,
                        snapshot_json: JSON.stringify(row),
                        created_at: timestamp,
                        updated_at: timestamp,
                    });
                }

                if (rowsToInsert.length > 0) {
                    await trx.batchInsert('data_favorites', rowsToInsert, FAVORITE_INSERT_CHUNK_SIZE);
                    inserted += rowsToInsert.length;
                }
            });

            return {
                success: true,
                data: {
                    ...check,
                    inserted,
                    updated,
                    skipped,
                },
            };
        } catch (error: any) {
            logger.error('[FavoriteService] Failed to add favorites', { error: error.message });
            return { success: false, message: error.message };
        }
    }

    async getFavoriteMap(
        caseId: string | number,
        targetTable: string,
        targetIds?: Array<string | number>,
    ): Promise<IpcResponse<Record<string, FavoriteMapItem>>> {
        try {
            const table = this.validateTargetTable(targetTable);
            const caseKnex = await getCaseDatabase(caseId);
            const ids = uniqueStrings(targetIds || []);
            let query = caseKnex('data_favorites').where('target_table', table);

            if (ids.length > 0) {
                query = query.whereIn('target_id', ids);
            }

            const rows: FavoriteStorageRow[] = await query.select('id', 'target_id', 'comment', 'updated_at');
            const map: Record<string, FavoriteMapItem> = {};
            rows.forEach(row => {
                map[String(row.target_id)] = {
                    id: row.id,
                    target_id: String(row.target_id),
                    comment: String(row.comment || ''),
                    updated_at: row.updated_at,
                };
            });

            return { success: true, data: map };
        } catch (error: any) {
            logger.error('[FavoriteService] Failed to get favorite map', { error: error.message });
            return { success: false, message: error.message, data: {} };
        }
    }

    async listFavorites(request: FavoriteListRequest): Promise<IpcResponse<FavoriteListResult>> {
        try {
            const targetTable = this.validateTargetTable(request.targetTable || 'bank');
            const caseKnex = await getCaseDatabase(request.caseId);
            const pagination = normalizeListPagination(request.page, request.pageSize);
            const search = String(request.search || '').trim();

            let query = caseKnex('data_favorites').where('target_table', targetTable);
            if (search) {
                query = query.where((builder: any) => {
                    builder
                        .where('comment', 'like', `%${search}%`)
                        .orWhere('snapshot_json', 'like', `%${search}%`)
                        .orWhere('target_id', 'like', `%${search}%`);
                });
            }

            const totalRow = await query.clone().count('* as count').first();
            const total = Number(totalRow?.count || 0);
            const orderColumn = request.orderBy === 'created_at' ? 'created_at' : 'updated_at';
            const orderDir = request.orderDir === 'asc' ? 'asc' : 'desc';
            const rows: FavoriteStorageRow[] = await query
                .orderBy(orderColumn, orderDir)
                .limit(pagination.pageSize)
                .offset(pagination.offset)
                .select('*');

            const data = rows.map(row => {
                const snapshot = safeParseSnapshot(row.snapshot_json);
                return {
                    ...snapshot,
                    id: row.target_id,
                    favorite_id: row.id,
                    favorite_comment: String(row.comment || ''),
                    favorite_created_at: row.created_at,
                    favorite_updated_at: row.updated_at,
                    target_table: row.target_table,
                    target_id: row.target_id,
                };
            });

            return {
                success: true,
                data: {
                    data,
                    total,
                    page: pagination.page,
                    pageSize: pagination.pageSize,
                    totalPages: Math.ceil(total / pagination.pageSize),
                },
            };
        } catch (error: any) {
            logger.error('[FavoriteService] Failed to list favorites', { error: error.message });
            return { success: false, message: error.message };
        }
    }

    async updateComment(request: FavoriteUpdateCommentRequest): Promise<IpcResponse<boolean>> {
        try {
            const targetTable = this.validateTargetTable(request.targetTable);
            const caseKnex = await getCaseDatabase(request.caseId);
            const count = await caseKnex('data_favorites')
                .where({ target_table: targetTable, target_id: String(request.targetId) })
                .update({
                    comment: String(request.comment || ''),
                    updated_at: nowIso(),
                });

            return { success: true, data: count > 0 };
        } catch (error: any) {
            logger.error('[FavoriteService] Failed to update comment', { error: error.message });
            return { success: false, message: error.message, data: false };
        }
    }

    async removeFavorites(request: FavoriteRemoveRequest): Promise<IpcResponse<number>> {
        try {
            const targetTable = this.validateTargetTable(request.targetTable);
            const targetIds = uniqueStrings(request.targetIds || []);
            if (targetIds.length === 0) return { success: true, data: 0 };

            const caseKnex = await getCaseDatabase(request.caseId);
            let removed = 0;
            for (const idChunk of chunk(targetIds, 500)) {
                removed += await caseKnex('data_favorites')
                    .where('target_table', targetTable)
                    .whereIn('target_id', idChunk)
                    .delete();
            }

            return { success: true, data: removed };
        } catch (error: any) {
            logger.error('[FavoriteService] Failed to remove favorites', { error: error.message });
            return { success: false, message: error.message, data: 0 };
        }
    }
}

export default new FavoriteService();
