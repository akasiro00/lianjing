/**
 * @file SearchService.ts
 * @description 搜索服务，提供基于 FTS5 的全文搜索功能，支持对档案、银行交易、通话记录等进行统一搜索
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import * as logger from '../utils/logger';
import { getCaseDatabaseInfo } from '../database/knex';

export interface ISearchResult {
    type: 'profile' | 'bank' | 'call' | 'other';
    id: number | string;
    title: string;
    subtitle?: string;
    match_preview?: string;
    score?: number; // 相关性分数
    full_data?: any; // 可选的完整行数据，用于快速查看
}

import { injectable } from 'inversify';

@injectable()
export class SearchService {

    /**
     * 为一批行建立 FTS 索引
     */
    static async indexBatch(trx: Knex, tableName: string, rows: any[], dataType: string): Promise<void> {
        if (!rows || rows.length === 0) return;

        try {
            // 1. 确保我们有行的 ID
            let idMap = new Map<string, number | string>();
            const rowsMissingIds = rows.filter(r => !r.id);

            if (rowsMissingIds.length > 0) {
                const rowHashes = rows.map(r => r.row_hash).filter(h => h);
                if (rowHashes.length > 0) {
                    const fetched = await trx(tableName)
                        .select('id', 'row_hash')
                        .whereIn('row_hash', rowHashes);

                    for (const f of fetched) {
                        idMap.set(f.row_hash, f.id);
                    }
                }
            }

            // 2. 构建 FTS 批次
            const batch: any[] = [];

            for (const row of rows) {
                const id = row.id || (row.row_hash ? idMap.get(row.row_hash) : null);
                if (!id) continue;

                let content = '';
                let title = '';

                if (dataType === 'bank') {
                    content = `${row.opponent_name || ''} ${row.opponent_account || ''} ${row.summary || ''} ${row.remark || ''}`;
                    title = row.opponent_name || '未知户名';
                } else if (dataType === 'call') {
                    content = `${row.other_number || ''} ${row.location || ''}`;
                    title = row.other_number || '未知号码';
                } else if (dataType === 'personal_info' || tableName === 'profile_entities') {
                    content = `${row.name || ''} ${row.id_card || ''} ${row.phone || row.phones || ''} ${row.address || ''}`;
                    title = row.name || '未知人员';
                } else {
                    content = Object.values(row).filter(v => typeof v === 'string').join(' ');
                    title = (row.name || row.title || 'Unknown');
                }

                if (content.trim()) {
                    batch.push({
                        content: content.trim(),
                        title: title,
                        original_table: tableName,
                        original_id: id,
                        data_type: dataType
                    });
                }
            }

            // 3. 插入 FTS 索引
            if (batch.length > 0) {
                await trx.batchInsert('fts_data_index', batch, 500);
            }

        } catch (e: any) {
            logger.error(`[SearchService] Index batch failed: ${e.message}`);
        }
    }

    /**
     * 统一搜索入口点
     */
    static async search(caseId: number, query: string, options: any = {}): Promise<ISearchResult[]> {
        try {
            logger.info(`[SearchService] Unified search called. CaseId: ${caseId}, Query: ${query}`);
            const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
            return await this.searchGlobal(caseKnex, query, options.limit || 20);
        } catch (e: any) {
            logger.error(`[SearchService] Search failed: ${e.message}`);
            return [];
        }
    }

    /**
     * 重建 FTS 索引 (完全重新索引)
     */
    static async rebuildIndex(caseId: number): Promise<{ success: boolean; message: string }> {
        try {
            const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
            logger.info(`[SearchService] Rebuilding FTS index for case ${caseId}...`);

            await caseKnex.transaction(async (trx) => {
                // 1. 清除现有索引
                await trx('fts_data_index').delete();

                // 2. 索引档案
                const profiles = await trx('profile_entities').select('id', 'name', 'id_card', 'phones', 'extra_data');
                if (profiles.length > 0) {
                    const batch = profiles.map(p => ({
                        content: `${p.name || ''} ${p.id_card || ''} ${p.phones || ''} ${p.extra_data || ''}`,
                        title: p.name || '未知人员',
                        original_table: 'profile_entities',
                        original_id: p.id,
                        data_type: 'profile'
                    }));
                    await trx.batchInsert('fts_data_index', batch, 500);
                }

                // 3. 索引银行交易 (分批)
                const hasBank = await trx.schema.hasTable('bank_transactions');
                if (hasBank) {
                    let offset = 0;
                    const limit = 2000;
                    while (true) {
                        const rows = await trx('bank_transactions')
                            .select('id', 'opponent_name', 'opponent_account', 'summary', 'remark')
                            .limit(limit)
                            .offset(offset);

                        if (rows.length === 0) break;

                        const batch = rows.map(r => ({
                            content: `${r.opponent_name || ''} ${r.opponent_account || ''} ${r.summary || ''} ${r.remark || ''}`,
                            title: r.opponent_name || '未知户名',
                            original_table: 'bank_transactions',
                            original_id: r.id,
                            data_type: 'bank'
                        }));
                        await trx.batchInsert('fts_data_index', batch, 500);
                        offset += limit;
                    }
                }

                // 4. 索引通话记录 (分批)
                const hasCall = await trx.schema.hasTable('call_logs');
                if (hasCall) {
                    let offset = 0;
                    const limit = 2000;
                    while (true) {
                        const rows = await trx('call_logs')
                            .select('id', 'other_number', 'location')
                            .limit(limit)
                            .offset(offset);

                        if (rows.length === 0) break;

                        const batch = rows.map(r => ({
                            content: `${r.other_number || ''} ${r.location || ''}`,
                            title: r.other_number || '未知号码',
                            original_table: 'call_logs',
                            original_id: r.id,
                            data_type: 'call'
                        }));
                        await trx.batchInsert('fts_data_index', batch, 500);
                        offset += limit;
                    }
                }
            });

            logger.info('[SearchService] FTS Index rebuild completed.');
            return { success: true, message: '索引重建完成' };
        } catch (error: any) {
            logger.error(`[SearchService] Rebuild index failed: ${error.message}`);
            return { success: false, message: `重建失败: ${error.message}` };
        }
    }

    /**
     * 使用 FTS5 执行全局搜索
     */
    static async searchGlobal(knex: Knex, query: string, limit: number = 50): Promise<ISearchResult[]> {
        if (!query || query.trim().length === 0) return [];

        const term = query.trim();
        const safeTerm = term.replace(/"/g, '""');
        const termLike = `%${term}%`;

        try {
            logger.info(`[SearchService] Global Search: ${term}`);

            // 1. FTS 搜索
            const ftsQuery = knex('fts_data_index')
                .whereRaw(`fts_data_index MATCH ?`, [`"${safeTerm}"`])
                .select('original_table', 'original_id', 'data_type', 'title', 'content')
                .orderByRaw('rank')
                .limit(limit);

            // 2. 档案 LIKE 搜索 (针对姓名/电话的回退/增强)
            const profileQuery = knex('profile_entities')
                .where('name', 'like', termLike)
                .orWhere('id_card', 'like', termLike)
                .orWhere('phones', 'like', termLike)
                .select('id', 'name', 'id_card', 'phones', 'extra_data')
                .limit(20);

            const [ftsResults, profileResults] = await Promise.all([ftsQuery, profileQuery]);

            const results: ISearchResult[] = [];
            const seenIds = new Set<string>();

            // 优先处理档案 LIKE 结果 (高优先级)
            for (const p of profileResults) {
                const key = `profile_${p.id}`;
                if (seenIds.has(key)) continue;
                seenIds.add(key);

                results.push({
                    type: 'profile',
                    id: p.id,
                    title: p.name || '未知',
                    subtitle: p.id_card || '',
                    match_preview: '精确匹配',
                    score: 100 // 最高分
                });
            }

            // 处理 FTS 结果
            for (const row of ftsResults) {
                const key = `${row.data_type}_${row.original_id}`;
                if (seenIds.has(key)) continue;
                seenIds.add(key);

                let matchPreview = '';
                const content = row.content || '';
                const idx = content.toLowerCase().indexOf(term.toLowerCase());
                if (idx >= 0) {
                    const start = Math.max(0, idx - 10);
                    const end = Math.min(content.length, idx + term.length + 20);
                    matchPreview = (start > 0 ? '...' : '') + content.substring(start, end) + (end < content.length ? '...' : '');
                } else {
                    matchPreview = content.substring(0, 50);
                }

                results.push({
                    type: row.data_type as any,
                    id: row.original_id,
                    title: row.title,
                    subtitle: '',
                    match_preview: matchPreview,
                    score: row.data_type === 'profile' ? 90 : 10 // FTS 中的档案也获得高分
                });
            }

            // 按分数降序排序
            return results.sort((a, b) => (b.score || 0) - (a.score || 0));

        } catch (error: any) {
            logger.error(`[SearchService] Search failed: ${error.message}`);
            // 如果 FTS 完全失败，回退到旧的 LIKE 搜索
            return this.searchGlobalLegacy(knex, term, limit);
        }
    }

    /**
     * 旧版 LIKE 搜索 (回退)
     */
    static async searchGlobalLegacy(knex: Knex, query: string, limit: number = 20): Promise<ISearchResult[]> {
        const term = query.trim();
        const termLike = `%${term}%`;
        const results: ISearchResult[] = [];

        try {
            // 1. 搜索档案
            const profileResults = await knex('profile_entities')
                .where('name', 'like', termLike)
                .orWhere('id_card', 'like', termLike)
                .select('*')
                .limit(5);

            for (const p of profileResults) {
                results.push({
                    type: 'profile',
                    id: p.id,
                    title: p.name || '未知',
                    subtitle: p.id_card,
                    match_preview: 'Legacy Match',
                    score: 5
                });
            }
            return results;
        } catch (e) { return []; }
    }

    private static getMatchPreview(data: any, term: string): string {
        // 查找匹配的字段
        const termLower = term.toLowerCase();
        if (data.extra_data && data.extra_data.toLowerCase().includes(termLower)) {
            // 尝试解析并查找键
            try {
                const json = JSON.parse(data.extra_data);
                for (const key in json) {
                    if (String(json[key]).toLowerCase().includes(termLower)) {
                        return `${key}: ${json[key]}`;
                    }
                }
            } catch (e) { }
            return '扩展信息匹配';
        }

        return '';
    }
}

export default SearchService;
