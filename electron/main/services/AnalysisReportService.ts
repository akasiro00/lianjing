/**
 * @file AnalysisReportService.ts
 * @description 分析报告服务，负责报告的保存、加载、删除和查询
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { getCaseDatabase } from '../database';
import * as logger from '../utils/logger';


import { injectable } from 'inversify';

@injectable()
export class AnalysisReportService {

    /**
     * 删除报告及其结果 (级联)
     */
    async deleteReport(caseId: string | number, reportId: number): Promise<boolean> {
        try {
            const knex = await getCaseDatabase(caseId);
            await knex('analysis_reports').where('id', reportId).delete();
            return true;
        } catch (error) {
            logger.error('[AnalysisReportService] Delete failed', { error });
            return false;
        }
    }

    /**
     * 清除特定算法的所有报告 (可选)
     */
    async clearReports(caseId: string | number, algorithmId: string): Promise<boolean> {
        try {
            const knex = await getCaseDatabase(caseId);
            if (algorithmId) {
                await knex('analysis_reports').where('algorithm_id', algorithmId).delete();
            } else {
                await knex('analysis_reports').delete(); // 清除所有
            }
            return true;
        } catch (error) {
            logger.error('[AnalysisReportService] Clear failed', { error });
            return false;
        }
    }

    /**
     * 保存分析报告到数据库
     * 替代之前的 JSON 文件实现
     */
    async saveReport(caseId: string | number, subjectId: string | null, reportData: any): Promise<{ success: boolean, reportId?: number }> {
        try {
            const knex = await getCaseDatabase(caseId);

            // 1. 准备元数据
            const algorithmId = reportData.pluginId || 'unknown';
            const algorithmName = reportData.pluginName || 'Unknown Algorithm';
            const subjectName = reportData.subjectName || 'Global';
            // 优先使用传入的 subjectId，如果存在则回退到 reportData.subjectId
            const distinctSubjectId = subjectId || reportData.subjectId || null;



            // [优化] 严格的单一历史策略：删除此算法+对象的所有先前报告
            // 我们在插入之前这样做以确保状态干净。
            await this.clearPreviousReports(knex, algorithmId, distinctSubjectId);

            const parameters = reportData.params ? JSON.stringify(reportData.params) : null;
            const results = reportData.results || [];
            const resultCount = results.length;

            // 2. 插入报告元数据
            const [reportId] = await knex('analysis_reports').insert({
                algorithm_id: algorithmId,
                algorithm_name: algorithmName,
                subject_id: distinctSubjectId || undefined, // 保存 ID
                subject_name: subjectName,
                parameters: parameters || undefined,
                result_count: resultCount,
                status: 'completed',
                created_at: new Date().toISOString()
            });


            // 3. 插入结果 (批量插入)
            if (resultCount > 0) {
                const CHUNK_SIZE = 500;
                for (let i = 0; i < resultCount; i += CHUNK_SIZE) {
                    const chunk = results.slice(i, i + CHUNK_SIZE).map((item: any) => ({
                        report_id: reportId,
                        content: JSON.stringify(item),
                        // 提取索引字段
                        indexed_score: typeof item.score === 'number' ? item.score : null,
                        indexed_amount: typeof item.amount === 'number' ? item.amount : null
                    }));
                    await knex('analysis_results').insert(chunk);
                }
            }

            logger.info(`[AnalysisReportService] Saved report ${reportId} with ${resultCount} results.`);

            return { success: true, reportId };

        } catch (error) {
            logger.error('[AnalysisReportService] Save failed', { error });
            console.error('[ReportService-DEBUG] Save failed', error);
            return { success: false };
        }
    }

    /**
     * 删除给定算法 + 对象的所有先前报告
     */
    private async clearPreviousReports(knex: any, algorithmId: string, subjectId: string | null) {
        try {
            let query = knex('analysis_reports').where('algorithm_id', algorithmId);

            if (subjectId) {
                query = query.where('subject_id', subjectId);
            } else {
                query = query.whereNull('subject_id');
            }

            const deleted = await query.delete();
            logger.info(`[AnalysisReportService] Cleared ${deleted} old reports for ${algorithmId} (Subject: ${subjectId})`);
        } catch (e) {
            logger.warn('[AnalysisReportService] Failed to clear old reports', e);
        }
    }

    /**
     * 获取报告列表
     */
    async getReportList(caseId: string | number, algorithmId?: string, subjectId?: string | number): Promise<any[]> {
        logger.info(`[AnalysisReportService] getReportList algo=${algorithmId} subject=${subjectId} type=${typeof subjectId}`);
        const knex = await getCaseDatabase(caseId);
        let query = knex('analysis_reports').orderBy('created_at', 'desc');

        if (algorithmId) {
            query = query.where('algorithm_id', algorithmId);
        }

        if (subjectId) {
            query = query.where('subject_id', subjectId);
        }

        const res = await query.select('*');
        logger.info(`[AnalysisReportService] getReportList returning ${res.length} items`);
        return res;
    }

    /**
     * 加载报告或复合摘要
     * @param caseId 案件 ID
     * @param reportId 特定报告 ID (可选)
     * @param subjectId 对象 ID (可选，触发复合查询)
     */
    async loadReport(caseId: string | number, reportId?: string | number, subjectId?: string | number): Promise<any | null> {
        try {
            const knex = await getCaseDatabase(caseId);

            // 模式 A: 通过 ID 加载特定报告
            if (reportId && !subjectId) {
                const id = Number(reportId);
                const report = await knex('analysis_reports').where('id', id).first();
                if (!report) return null;

                // 返回元数据。结果通过分页 API 加载。
                // 更新：如果结果数量很少（例如图表数据存储为 1 行，或小表），
                // 立即加载，以便前端无需额外的 API 调用即可渲染图表。


                let loadedData: any[] = [];
                if (report.result_count! > 0 && report.result_count! <= 2000) {
                    const results = await knex('analysis_results').where('report_id', id).select('id', 'content');
                    loadedData = results.map((r: any) => {
                        const parsed = JSON.parse(r.content);
                        return { ...parsed, _result_id: r.id };
                    });
                    // Decrypt rows for display
                    // loadedData = EncryptionService.decryptRows(loadedData);
                }

                return {
                    ...report,
                    results: [{
                        pluginId: report.algorithm_id,
                        pluginName: report.algorithm_name,
                        reportId: report.id,
                        resultCount: report.result_count,
                        data: loadedData // 现在为小数据集填充
                    }]
                };
            }

            // 模式 B: 加载对象的复合摘要 (仪表板模式)
            // 如果提供了 subjectId，则按其查询。

            let query = knex('analysis_reports');

            if (subjectId) {
                query = query.where('subject_id', String(subjectId));
            } else {
                // 全局上下文 (如果两者都未定义/为空)
                query = query.whereNull('subject_id');
            }

            const latestIds = await query
                .groupBy('algorithm_id')
                .select(knex.raw('MAX(id) as id'));

            if (latestIds.length === 0) return null;

            const ids = latestIds.map((r: any) => r.id);
            const reports = await knex('analysis_reports').whereIn('id', ids).select('*');

            // 构建复合对象
            const subjectName = reports.length > 0 ? reports[0].subject_name : (subjectId ? 'Unknown' : '全量数据');

            const results = await Promise.all(reports.map(async (r: any) => {
                let loadedData: any[] = [];
                // 如果数据量小则填充数据 (例如图表数据存储为 1 行)
                if (r.result_count > 0 && r.result_count <= 2000) {
                    const rows = await knex('analysis_results').where('report_id', r.id).select('id', 'content'); // Select ID
                    loadedData = rows.map((row: any) => {
                        const parsed = JSON.parse(row.content);
                        return { ...parsed, _result_id: row.id }; // Inject ID
                    });
                    // Decrypt rows
                    // loadedData = EncryptionService.decryptRows(loadedData);
                }

                return {
                    type: r.algorithm_id, // 前端使用 'type' 或 'pluginId'
                    pluginId: r.algorithm_id,
                    pluginName: r.algorithm_name,
                    reportId: r.id,
                    resultCount: r.result_count, // 添加计数
                    meta: { duration: 0 }, // 丢失持续时间
                    data: loadedData // 已填充 (如果很大则为空)
                };
            }));

            return {
                caseId,
                subjectId,
                subjectName,
                createdAt: new Date().toISOString(), // 虚拟时间戳
                results
            };

        } catch (error) {
            logger.error('[AnalysisReportService] Load failed', error);
            return null;
        }
    }

    /**
     * 服务端分页逻辑
     */
    async getPagedResults(
        caseId: string | number,
        reportId: number,
        page: number,
        pageSize: number,
        orderBy?: string,
        orderDir?: 'asc' | 'desc',
        searchQuery?: string
    ): Promise<{ total: number, data: any[] }> {
        logger.info(`[AnalysisReportService] getPagedResults reportId=${reportId} search=${searchQuery}`);
        const knex = await getCaseDatabase(caseId);

        const offset = (page - 1) * pageSize;

        let query = knex('analysis_results')
            .where('report_id', reportId);

        if (searchQuery) {
            // 对 JSON 内容进行简单的文本搜索
            // Note: If content is encrypted, simple text search fails. 
            // We would need to encrypt term if we know the column? 
            // But JSON structure is unknown here. 
            // For now, keep as is (might not find encrypted data).
            query = query.where('content', 'like', `%${searchQuery}%`);
            logger.info(`[AnalysisReportService] Applied search filter: %${searchQuery}%`);
        }

        // 获取总数 (过滤后)
        const [countResult] = await query.clone().count('id as total');

        if (orderBy && /^[a-zA-Z0-9_]+$/.test(orderBy)) {
            const direction = orderDir === 'desc' ? 'desc' : 'asc';

            // 优化：如果排序字段是 score 或 amount，使用索引列
            if (orderBy === 'score') {
                query = query.orderBy('indexed_score', direction);
            } else if (orderBy === 'amount') {
                query = query.orderBy('indexed_amount', direction);
            } else {
                // 使用 SQLite json_extract 按 JSON 字段排序
                query = query.orderByRaw(`json_extract(content, '$.${orderBy}') ${direction}`);
            }
        } else {
            query = query.orderBy('id', 'asc'); // 默认顺序
        }

        const rows = await query
            .limit(pageSize)
            .offset(offset)
            .select('id', 'content'); // Select ID

        let data = rows.map((r: any) => {
            const parsed = JSON.parse(r.content);
            return { ...parsed, _result_id: r.id }; // Inject ID
        });

        // Decrypt paginated results (Removed)
        // data = EncryptionService.decryptRows(data);

        return {
            total: Number((countResult as any).total),
            data: data
        };
    }
}

export default new AnalysisReportService();
