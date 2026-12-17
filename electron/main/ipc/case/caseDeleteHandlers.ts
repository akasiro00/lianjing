import { ipcMain } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { closeCaseKnex, getMainKnex } from '../../database/knex';
import { fileExists } from '../../utils/caseFileUtils';
import * as logger from '../../utils/logger';
import { handleIpc } from '../../utils/ipcHelper';
import { resolveCaseDatabasePath } from './caseStorageUtils';

async function deleteDatabaseFile(dbPath: string): Promise<void> {
    const maxRetries = 10;
    let retry = 0;
    let deleted = false;

    while (retry < maxRetries && !deleted) {
        try {
            if (await fileExists(dbPath)) {
                await new Promise(resolve => setTimeout(resolve, 300 * (retry + 1)));
                await fs.unlink(dbPath);
                logger.info(`[IPC:delete-case] 成功删除案件数据库文件`, { path: dbPath });
            } else {
                logger.warn(`[IPC:delete-case] 指定路径未找到数据库文件`, { path: dbPath });
            }
            deleted = true;
        } catch (fsErr: any) {
            logger.warn(`[IPC:delete-case] 删除案件文件失败 (尝试 ${retry + 1}/${maxRetries})`, { error: fsErr.message, code: fsErr.code });
            if (fsErr.code === 'EBUSY' || fsErr.code === 'EPERM') {
                retry++;
            } else {
                try {
                    const trashPath = `${dbPath}.deleted.${Date.now()}`;
                    await fs.rename(dbPath, trashPath);
                    logger.info(`[IPC:delete-case] 已将锁定文件重命名为 ${trashPath}`);
                    deleted = true;
                } catch (renameErr) {
                    logger.error(`[IPC:delete-case] 重命名锁定文件失败`, { error: renameErr });
                    break;
                }
            }
        }
    }

    if (!deleted) {
        logger.error(`[IPC:delete-case] 严重错误: 重试后仍无法删除数据库文件`, { path: dbPath });
    }
}

async function removeSidecarDatabaseFiles(dbPath: string): Promise<void> {
    try {
        const walPath = `${dbPath}-wal`;
        const shmPath = `${dbPath}-shm`;
        if (await fileExists(walPath)) await fs.unlink(walPath);
        if (await fileExists(shmPath)) await fs.unlink(shmPath);
    } catch (e) {
        logger.warn('[IPC:delete-case] 清理 WAL/SHM 文件失败', e);
    }
}

async function removeCaseAttachments(projectRoot: string, caseId: number | string): Promise<void> {
    try {
        const attachmentsDir = path.join(projectRoot, 'attachments', `case_${caseId}`);
        if (await fileExists(attachmentsDir)) {
            await fs.rm(attachmentsDir, { recursive: true, force: true });
            logger.info(`[IPC:delete-case] 已删除案件附件`, { path: attachmentsDir });
        }
    } catch (e) {
        logger.error('[IPC:delete-case] 删除附件失败', e);
    }
}

export function registerCaseDeleteHandlers(projectRoot: string): void {
    ipcMain.handle('delete-case', handleIpc(async (event, caseId) => {
        const knex = getMainKnex();
        logger.info(`[IPC:delete-case] 请求删除案件 ${caseId}`);

        const caseInfo = await knex('cases')
            .select('db_path', 'case_number')
            .where('id', caseId)
            .first();

        if (!caseInfo) {
            throw new Error('未找到案件');
        }

        // 先清理该案件的分析执行：已完成执行的分页 provider 闭包持有 caseKnex 引用，
        // 且清理逻辑会删除案件库中的临时结果表——必须在连接关闭/文件删除之前执行。
        // 只清理本案件的（审查报告 L-6），其他案件正在查看的结果不受影响
        try {
            const { analysisPluginV1ExecutionRegistry } = await import('../../services/analysis-plugin-v1/analysisPluginV1ExecutionRegistry');
            await analysisPluginV1ExecutionRegistry.cleanupCase(caseId);
        } catch (cleanupError) {
            logger.warn('[IPC:delete-case] 清理分析执行注册表失败（不阻断删除）', cleanupError);
        }

        logger.info(`[IPC:delete-case] 正在关闭案件 ${caseId} 的数据库连接`);
        await closeCaseKnex(String(caseId));

        const changes = await knex('cases')
            .where('id', caseId)
            .delete();
        logger.info(`[IPC:delete-case] 已从主数据库删除案件记录`);

        if (caseInfo.db_path) {
            const dbPath = await resolveCaseDatabasePath(caseInfo.db_path, knex, 'IPC:delete-case');
            logger.info(`[IPC:delete-case] 尝试删除数据库文件: ${dbPath}`);

            await deleteDatabaseFile(dbPath);
            await removeSidecarDatabaseFiles(dbPath);
            await removeCaseAttachments(projectRoot, caseId);
        }

        return { changes };
    }));
}
