/**
 * @file MarkService.ts
 * @description 数据标记服务，负责增删改查高亮标记
 */

import { getCaseDatabase } from '../database';
import * as logger from '../utils/logger';

import { injectable } from 'inversify';

@injectable()
export class MarkService {

    /**
     * 添加或更新标记
     */
    async addMark(caseId: string | number, targetTable: string, targetId: string | number, style: string, comment?: string) {
        try {
            const knex = await getCaseDatabase(caseId);

            // Validate targetTable
            if (!/^[a-zA-Z0-9_]+$/.test(targetTable)) {
                throw new Error(`Invalid target table name: ${targetTable}`);
            }

            const targetIdStr = String(targetId);

            // 使用 insert ... on conflict (upsert)
            // SQLIte Upsert Syntax:
            await knex('data_marks')
                .insert({
                    target_table: targetTable,
                    target_id: targetIdStr,
                    mark_style: style,
                    comment: comment || '',
                    created_at: knex.fn.now()
                })
                .onConflict(['target_table', 'target_id'])
                .merge({ // 更新样式和备注
                    mark_style: style,
                    comment: comment || '',
                    created_at: knex.fn.now()
                });

            return { success: true };
        } catch (error: any) {
            logger.error('[MarkService] Failed to add mark', { error: error.message });
            return { success: false, message: error.message };
        }
    }

    /**
     * 移除标记
     */
    async removeMark(caseId: string | number, targetTable: string, targetId: string | number) {
        try {
            const knex = await getCaseDatabase(caseId);

            // Validate targetTable
            if (!/^[a-zA-Z0-9_]+$/.test(targetTable)) {
                throw new Error(`Invalid target table name: ${targetTable}`);
            }

            await knex('data_marks')
                .where({
                    target_table: targetTable,
                    target_id: String(targetId)
                })
                .delete();
            return { success: true };
        } catch (error: any) {
            logger.error('[MarkService] Failed to remove mark', error);
            return { success: false, message: error.message };
        }
    }

    /**
     * 批量获取标记
     * @param caseId 
     * @param targetTable 
     * @param targetIds (可选) 如果提供，只查询特定的 ID 列表
     */
    async getMarks(caseId: string | number, targetTable: string, targetIds?: (string | number)[]) {
        try {
            const knex = await getCaseDatabase(caseId);
            let query = knex('data_marks').where('target_table', targetTable);

            if (targetIds && targetIds.length > 0) {
                const ids = targetIds.map(String);
                query = query.whereIn('target_id', ids);
            }

            const marks = await query.select('target_id', 'mark_style', 'comment');

            // 返回 Map 形式以便前端快速查找: { [id]: style }
            const resultMap: Record<string, string> = {};
            marks.forEach((m: any) => {
                resultMap[m.target_id] = m.mark_style;
            });
            return { success: true, data: resultMap };

        } catch (error: any) {
            logger.error('[MarkService] Failed to get marks', error);
            return { success: false, message: error.message, data: {} };
        }
    }
}

export default new MarkService();
